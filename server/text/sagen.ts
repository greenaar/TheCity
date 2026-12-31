// Texts of legends, songs, customs and sayings (server/sagen.ts), per language.
import { tx } from "../../shared/i18n.ts";
type M = { title: string; yes: string; no: string; lage: string };
type N = (n: string) => string;

const en = {
  wonders: ["And that night, they say, the bells rang by themselves.", "And a white stag stood at the edge of the forest and watched.", "The moon is said to have been red as a copper kettle.", "The oldest swear that the brook ran uphill that day.", "And for three days no cock crowed.", "Since then the milk there never turns sour, people say."],
  told: (t: string, x: string): string => `At the inn ${t} tells the old story again: “${x}”`,
  heard: (n: string): string => n ? `At the inn they told of ${n}. I want to be part of a story like that.` : "At the inn they told an old story.",
  songs: [(n) => `The Ballad of ${n}`, (n) => `${n}, Rise Up Early`, (n) => `Where Has ${n} Gone?`, (n) => `Three Cups for ${n}`] as N[],
  newSong: (a: string, s: string): string => `${a} has put the story to music. By midnight the whole inn is singing “${s}”.`,
  customs: ["everybody puts a candle in the window", "nobody locks the door", "the oldest get the first slice of bread", "the children ring the bell at sunrise", "flowers float down the brook", "enemies drink from one cup", "everybody wears something green", "a chair stays empty at every table"],
  newCustom: (c: string, n?: string): string => `It has become a custom: once a year ${c}${n ? `, in memory of ${n}` : ""}.`, feast: (c: string, n?: string): string => `Today it is the custom that ${c}${n ? `, as in the story of ${n}` : ""}.`,
  say: { stubborn: (n) => `“As stubborn as ${n}”`, curious: (n) => `“${n} would have looked behind it”`, brave: (n) => `“${n} would not have run”`, careful: (n) => `“Look twice, like ${n}”`, merry: (n) => `“Loud as a table with ${n}”`, honest: (n) => `“Honest as ${n}”` } as Record<"stubborn" | "curious" | "brave" | "careful" | "merry" | "honest", N>,
  newSaying: (s: string, n: string): string => `${n} is gone, but a saying remains in the village: ${s}.`,
  stone: (n: string, c: number): M => ({ title: `Shall we set up a memorial stone for ${n}?`, yes: "set up the stone", no: "the story is enough", lage: `Everybody knows the story of ${n}. A carved stone would cost ${c} coins and remind even those who come after us.` }),
  stoneYes: ((n) => `A memorial stone for ${n} is set up. Somebody has already laid flowers there.`) as N, stoneNo: ((n) => `There will be no stone for ${n}. The story goes on without it.`) as N,
};
const de: typeof en = {
  wonders: ["Und in jener Nacht, heißt es, läuteten die Glocken von selbst.", "Und am Waldrand stand ein weißer Hirsch und sah zu.", "Der Mond soll rot gewesen sein wie ein Kupferkessel.", "Die Ältesten schwören, der Bach sei an dem Tag bergauf geflossen.", "Und drei Tage lang krähte kein Hahn.", "Seitdem wird die Milch dort nie sauer, sagt man."],
  told: (t, x) => `Im Wirtshaus erzählt ${t} wieder die alte Geschichte: „${x}“`,
  heard: (n) => n ? `Im Wirtshaus wurde von ${n} erzählt. In so einer Geschichte will ich auch einmal vorkommen.` : "Im Wirtshaus wurde eine alte Geschichte erzählt.",
  songs: [(n) => `Die Ballade von ${n}`, (n) => `${n}, steh früh auf`, (n) => `Wohin ist ${n} gegangen?`, (n) => `Drei Becher auf ${n}`],
  newSong: (a, s) => `${a} hat die Geschichte vertont. Um Mitternacht singt das ganze Wirtshaus „${s}“.`,
  customs: ["alle eine Kerze ins Fenster stellen", "niemand die Tür abschließt", "die Ältesten die erste Scheibe Brot bekommen", "die Kinder bei Sonnenaufgang die Glocke läuten", "Blumen den Bach hinabtreiben", "Feinde aus einem Becher trinken", "alle etwas Grünes tragen", "an jedem Tisch ein Stuhl leer bleibt"],
  newCustom: (c, n) => `Es ist Brauch geworden, dass einmal im Jahr ${c}${n ? `, zum Andenken an ${n}` : ""}.`, feast: (c, n) => `Heute ist es Brauch, dass ${c}${n ? `, wie in der Geschichte von ${n}` : ""}.`,
  say: { stubborn: (n) => `„Stur wie ${n}“`, curious: (n) => `„${n} hätte dahintergeschaut“`, brave: (n) => `„${n} wäre nicht weggelaufen“`, careful: (n) => `„Schau zweimal hin, wie ${n}“`, merry: (n) => `„Laut wie ein Tisch mit ${n}“`, honest: (n) => `„Ehrlich wie ${n}“` },
  newSaying: (s, n) => `${n} ist nicht mehr da, aber eine Redensart bleibt im Dorf: ${s}.`,
  stone: (n, c) => ({ title: `Sollen wir einen Gedenkstein für ${n} aufstellen?`, yes: "den Stein aufstellen", no: "die Geschichte genügt", lage: `Alle kennen die Geschichte von ${n}. Ein behauener Stein würde ${c} Taler kosten und noch die erinnern, die nach uns kommen.` }),
  stoneYes: (n) => `Ein Gedenkstein für ${n} steht. Jemand hat schon Blumen hingelegt.`, stoneNo: (n) => `Es wird keinen Stein für ${n} geben. Die Geschichte geht auch ohne ihn weiter.`,
};
const pl: typeof en = {
  wonders: ["A tamtej nocy, jak mówią, dzwony dzwoniły same.", "A na skraju lasu stał biały jeleń i patrzył.", "Księżyc był podobno czerwony jak miedziany kocioł.", "Najstarsi przysięgają, że strumień płynął tego dnia pod górę.", "I przez trzy dni nie zapiał żaden kogut.", "Od tamtej pory mleko nigdy tam nie kwaśnieje, mówią ludzie."],
  told: (t, x) => `W gospodzie ${t} znów opowiada starą historię: „${x}”`,
  heard: (n) => n ? `W gospodzie była dziś opowieść, a w niej ${n}. Też chcę kiedyś trafić do takiej opowieści.` : "W gospodzie opowiadano starą historię.",
  songs: [(n) => `Ballada: ${n}`, (n) => `${n}, wstawaj wcześnie`, (n) => `Gdzie jest ${n}?`, (n) => `Trzy kubki, ${n}`],
  newSong: (a, s) => `${a} układa do tej historii melodię. O północy cała gospoda śpiewa „${s}”.`,
  customs: ["wszyscy stawiają świecę w oknie", "nikt nie zamyka drzwi na klucz", "najstarsi dostają pierwszą kromkę chleba", "dzieci biją w dzwon o wschodzie słońca", "kwiaty płyną z prądem strumienia", "wrogowie piją z jednego kubka", "wszyscy noszą coś zielonego", "przy każdym stole jedno krzesło zostaje puste"],
  newCustom: (c, n) => `Stało się to zwyczajem: raz w roku ${c}${n ? ` (na pamiątkę: ${n})` : ""}.`, feast: (c, n) => `Dziś zgodnie ze zwyczajem ${c}${n ? `, jak w opowieści (${n})` : ""}.`,
  say: { stubborn: (n) => `„Upór jak ${n}”`, curious: (n) => `„${n} zagląda i za to”`, brave: (n) => `„${n} nie ucieka”`, careful: (n) => `„Patrz dwa razy, jak ${n}”`, merry: (n) => `„Głośno jak przy stole, gdzie siedzi ${n}”`, honest: (n) => `„Uczciwość jak ${n}”` },
  newSaying: (s, n) => `Odchodzi ${n}, ale we wsi zostaje powiedzenie: ${s}.`,
  stone: (n, c) => ({ title: `Czy postawić kamień pamiątkowy (${n})?`, yes: "postawić kamień", no: "wystarczy opowieść", lage: `Wszyscy znają tę opowieść, a w niej ${n}. Rzeźbiony kamień kosztowałby ${c} monet i przypominałby o niej nawet tym, którzy przyjdą po nas.` }),
  stoneYes: (n) => `Stoi już kamień pamiątkowy: ${n}. Ktoś położył tam kwiaty.`, stoneNo: (n) => `Nie będzie kamienia (${n}). Opowieść żyje dalej i bez niego.`,
};
export const T = tx({ en, de, pl });
