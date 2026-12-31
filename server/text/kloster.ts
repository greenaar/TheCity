// Texts of the monastery (server/kloster.ts), per language.
import { tx } from "../../shared/i18n.ts";
interface M { title: string; yes: string; no: string; lage: string }
const en = {
  come: "Two travellers in brown robes sit by the well and share their bread with the children. Their order is looking for land for a small monastery.",
  landMotion: { title: "Land for the order?", yes: "Give them land at the edge of the village", no: "Send them on their way", lage: "A small order asks for land for a monastery. They bring books and herbs and look after the sick, but they will want a say." } as M,
  landYes: "The order gets its land. Now the monastery has to be built.", landNo: "The council turns the order down. The two travellers thank the village for the soup and move on.",
  moveIn: (ns: string[]): string => `The gate of the monastery opens for the first time. ${ns.join(", ")} move in with four bundles, a crate of books and a cat.`,
  sent: (n: string): string => `The order sends ${n} to the monastery, so that the choir has enough voices again.`,
  book: (n: string, t: string): string => `${n} has finished a copy of "${t}" at the monastery. The scholars are already queuing.`, titles: ["On the Healing Herbs", "The Course of the Stars", "On Bees and Wax", "The Art of Measuring", "Travels to the South"],
  home: "goes back to the monastery", pray: "sings the prayers in the chapel", gardenWalk: "goes into the monastery garden", garden: "weeds the herb beds", copy: "copies a book, line by line",
  sickWalk: (n: string): string => `carries a jug of herbal tea to ${n}`, sickDo: (n: string): string => `sits at the bedside of ${n}`,
  wish: {
    grain: { title: "Grain for the monastery?", yes: "Give them 80 sacks", no: "They should live from their garden", lage: "The monastery feeds beggars at its gate and asks the village for grain." },
    sunday: { title: "Quiet Sundays?", yes: "No music on Sunday evenings", no: "Sunday belongs to the people", lage: "The order finds the dancing on Sunday evenings unseemly and asks for quiet, for half a year." },
    coins: { title: "A bell for the monastery?", yes: "Pay for the bell", no: "The church bell is enough", lage: "The monastery would like a small bell of its own and asks for a contribution of 90 coins." },
    school: { title: "Lessons at the monastery?", yes: "Let them teach", no: "The school is enough", lage: "The order offers to teach reading and writing to whoever wants to learn, but it wants to choose the books." },
  } as Record<"grain" | "sunday" | "coins" | "school", M>,
  yes: { grain: "The sacks are carried to the monastery. Nobody leaves its gate hungry now.", sunday: "On Sunday evenings the fiddle stays in its case.", coins: "Soon a second bell rings, a little higher than the one of the church.", school: "Lessons begin at the monastery. By candlelight even the old ones learn their letters." } as Record<string, string>,
  no: "The order takes the refusal without a word. That says enough.", shut: "The order has been refused once too often. The gate of the monastery stays shut, and nobody comes to the sick any more.", empty: "The council agrees, but the stores are empty. The order is patient.",
};
const de: typeof en = {
  come: "Zwei Reisende in braunen Kutten sitzen am Brunnen und teilen ihr Brot mit den Kindern. Ihr Orden sucht Land für ein kleines Kloster.",
  landMotion: { title: "Land für den Orden?", yes: "Ihnen Land am Dorfrand geben", no: "Sie weiterziehen lassen", lage: "Ein kleiner Orden bittet um Land für ein Kloster. Er bringt Bücher und Kräuter und pflegt Kranke, will aber auch mitreden." },
  landYes: "Der Orden bekommt sein Land. Nun muss das Kloster gebaut werden.", landNo: "Der Rat weist den Orden ab. Die beiden Reisenden danken für die Suppe und ziehen weiter.",
  moveIn: (ns) => `Zum ersten Mal öffnet sich die Klosterpforte. ${ns.join(", ")} ziehen ein, mit vier Bündeln, einer Kiste Bücher und einer Katze.`,
  sent: (n) => `Der Orden schickt ${n} ins Kloster, damit der Chor wieder genug Stimmen hat.`,
  book: (n, t) => `${n} hat im Kloster eine Abschrift von „${t}“ vollendet. Die Gelehrten stehen schon Schlange.`, titles: ["Von den Heilkräutern", "Der Lauf der Sterne", "Von Bienen und Wachs", "Die Kunst des Messens", "Reisen in den Süden"],
  home: "geht zurück ins Kloster", pray: "singt die Gebete in der Kapelle", gardenWalk: "geht in den Klostergarten", garden: "jätet die Kräuterbeete", copy: "schreibt ein Buch ab, Zeile für Zeile",
  sickWalk: (n) => `bringt ${n} einen Krug Kräutertee`, sickDo: (n) => `sitzt bei ${n} am Krankenbett`,
  wish: {
    grain: { title: "Korn für das Kloster?", yes: "Ihnen 80 Säcke geben", no: "Sie sollen von ihrem Garten leben", lage: "Das Kloster speist Bettler an der Pforte und bittet das Dorf um Korn." },
    sunday: { title: "Stille Sonntage?", yes: "Keine Musik am Sonntagabend", no: "Der Sonntag gehört den Leuten", lage: "Der Orden findet das Tanzen am Sonntagabend unziemlich und bittet um Ruhe, für ein halbes Jahr." },
    coins: { title: "Eine Glocke für das Kloster?", yes: "Die Glocke bezahlen", no: "Die Kirchenglocke reicht", lage: "Das Kloster wünscht sich eine kleine eigene Glocke und bittet um einen Beitrag von 90 Talern." },
    school: { title: "Unterricht im Kloster?", yes: "Sie unterrichten lassen", no: "Die Schule reicht", lage: "Der Orden bietet allen, die wollen, Unterricht im Lesen und Schreiben an, will aber die Bücher aussuchen." },
  },
  yes: { grain: "Die Säcke werden ins Kloster getragen. An der Pforte geht jetzt niemand mehr hungrig weg.", sunday: "Am Sonntagabend bleibt die Fiedel im Kasten.", coins: "Bald läutet eine zweite Glocke, etwas heller als die der Kirche.", school: "Im Kloster beginnt der Unterricht. Bei Kerzenlicht lernen sogar die Alten noch Buchstaben." },
  no: "Der Orden nimmt die Absage wortlos hin. Das sagt genug.", shut: "Der Orden wurde einmal zu oft abgewiesen. Die Klosterpforte bleibt zu, und niemand kommt mehr zu den Kranken.", empty: "Der Rat stimmt zu, aber die Speicher sind leer. Der Orden hat Geduld.",
};
const pl: typeof en = {
  come: "Przy studni siedzi dwoje podróżnych w brązowych habitach i dzieli się chlebem z dziećmi. Ich zakon szuka ziemi pod mały klasztor.",
  landMotion: { title: "Ziemia dla zakonu?", yes: "Dać im ziemię na skraju wsi", no: "Niech idą dalej", lage: "Mały zakon prosi o ziemię pod klasztor. Przynosi księgi i zioła, opiekuje się chorymi, ale chce też mieć coś do powiedzenia." },
  landYes: "Zakon dostaje ziemię. Teraz trzeba zbudować klasztor.", landNo: "Rada odmawia zakonowi. Podróżni dziękują za zupę i ruszają dalej.",
  moveIn: (ns) => `Furta klasztoru otwiera się po raz pierwszy. Wprowadzają się: ${ns.join(", ")}, z czterema tobołkami, skrzynią ksiąg i kotem.`,
  sent: (n) => `Zakon przysyła do klasztoru nową osobę: ${n}. Chór znów ma dość głosów.`,
  book: (n, t) => `W klasztorze gotowy jest odpis księgi „${t}”. Przepisywanie: ${n}. Uczeni już stoją w kolejce.`, titles: ["O ziołach leczniczych", "Bieg gwiazd", "O pszczołach i wosku", "Sztuka mierzenia", "Podróże na południe"],
  home: "wraca do klasztoru", pray: "śpiewa modlitwy w kaplicy", gardenWalk: "idzie do klasztornego ogrodu", garden: "piele grządki z ziołami", copy: "przepisuje księgę, wers po wersie",
  sickWalk: (n) => `niesie dzban ziołowej herbaty, czeka ${n}`, sickDo: (n) => `siedzi przy łóżku, choruje ${n}`,
  wish: {
    grain: { title: "Zboże dla klasztoru?", yes: "Dać im 80 worków", no: "Niech żyją ze swojego ogrodu", lage: "Klasztor karmi żebraków przy furcie i prosi wieś o zboże." },
    sunday: { title: "Ciche niedziele?", yes: "Bez muzyki w niedzielne wieczory", no: "Niedziela należy do ludzi", lage: "Zakon uważa niedzielne tańce za niestosowne i prosi o ciszę przez pół roku." },
    coins: { title: "Dzwon dla klasztoru?", yes: "Zapłacić za dzwon", no: "Wystarczy dzwon kościelny", lage: "Klasztor chciałby mieć własny mały dzwon i prosi o 90 talarów." },
    school: { title: "Nauka w klasztorze?", yes: "Niech uczą", no: "Wystarczy szkoła", lage: "Zakon proponuje chętnym naukę czytania i pisania, ale chce sam wybierać księgi." },
  },
  yes: { grain: "Worki trafiają do klasztoru. Nikt już nie odchodzi od furty z pustym żołądkiem.", sunday: "W niedzielne wieczory skrzypce zostają w futerale.", coins: "Wkrótce dzwoni drugi dzwon, trochę wyższy niż kościelny.", school: "W klasztorze zaczyna się nauka. Przy świecach nawet starsi uczą się liter." },
  no: "Zakon przyjmuje odmowę bez słowa. To mówi samo za siebie.", shut: "Zakonowi odmówiono o jeden raz za dużo. Furta klasztoru pozostaje zamknięta i nikt już nie przychodzi do chorych.", empty: "Rada się zgadza, ale spichlerze są puste. Zakon jest cierpliwy.",
};
export const T = tx({ en, de, pl });
