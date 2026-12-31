// Texts of the furniture (server/tischler.ts), per language.
import { tx } from "../../shared/i18n.ts";
import type { Piece } from "../../shared/protocol.ts";
type Two = ((a: string, b: string) => string)[];
const en = {
  first: (a: string): string => `${a} opens a joiner's workshop. The first table has four legs, and three of them agree.`, heir: (a: string): string => `${a} takes over the joiner's workshop, including a drawer nobody has ever been able to open.`,
  piece: { bed: "a proper bed", dresser: "a dresser", rocker: "a rocking chair", bench: "a corner bench", cradle: "a cradle", shelf: "a shelf" } as Record<Piece, string>, crooked: (x: string): string => `${x} (home-made, leaning)`, inHouse: (L: string[]): string => `Furniture: ${L.join(", ")}`,
  made: {
    bed: [(h, a) => `${h} has a new bed by ${a}. It does not creak, which at night makes everybody nervous.`, (h, a) => `${a} carries a bed into ${h}, then out again, takes the door off, and carries it in.`],
    dresser: [(h, a) => `A dresser by ${a} stands in ${h}. The good plates have moved in, and may be looked at.`, (h, a) => `${h} owns a dresser now, with a secret drawer. ${a} has told everybody where it is.`],
    rocker: [(h, a) => `${a} delivers a rocking chair to ${h}. There is a list of who may sit in it, and when.`, (h, a) => `In ${h} a rocking chair by ${a} rocks quietly by itself. That is the cat.`],
    bench: [(h, a) => `${h} gets a corner bench by ${a}. Whoever sits in the middle stays until everybody has finished.`, (h, a) => `A bench from the workshop of ${a} now goes round the corner in ${h}, as intended.`],
    cradle: [(h, a) => `${a} has built a cradle for ${h}, with a carved moon. The baby prefers the laundry basket.`, (h, a) => `A cradle arrives at ${h}. ${a} rocked it all the way there, out of habit.`],
    shelf: [(h, a) => `${h} has a shelf by ${a}. It is level. People come with marbles to see it.`, (h, a) => `${a} puts up a shelf in ${h}. By the evening it is full, and nobody knows of what.`],
  } as Record<Piece, Two>,
  own: [(a, p) => `${a} has built ${p} without any help. It stands straight. ${a} mentions it only at every opportunity.`, (a, p) => `Who needs a joiner? ${a} has made ${p}, and there are only two screws left over.`] as Two,
  skew: [(a, p) => `${a} has built ${p} alone. It leans a little, but always in the same direction.`, (a, p) => `The plan said ${p}. What ${a} has built is related to it, on the mother's side.`, (a, p) => `At the house of ${a} stands ${p}, home-made. A folded letter under one leg helps.`] as Two,
  crash: [(g, h) => `${g} was sitting on the best chair of ${h} when it stopped being one. The soup went along.`, (g, h) => `At the table of ${h} a chair gives way under ${g}, in the middle of the word "solid".`, (g, h) => `A crack, a silence, a hat on the floor: ${g} was a guest of ${h}. It was the good chair.`] as Two,
  motion: { title: "Test every chair?", yes: "Two people must sit first", no: "Sit at your own risk", lage: "A chair has collapsed under a guest. In future two people could sit on every new chair before it leaves the workshop." }, motionYes: "Every new chair is now tested by two people at once. There are already volunteers for the padded ones.", motionNo: "No test. Guests may bring a cushion.",
  walk: "goes to the joiner's workshop", work: ["planes a board that was already smooth", "looks for the pencil behind the ear", "glues, holds, and must not sneeze", "measures twice and frowns once"], stool: "In the inn a stool has lost a leg. It was the stool's best leg.", gift: "The joiner has sent a cart round: a new piece of furniture for every house. In some of them people now have to climb in through the window.", cushions: "Everybody has been given a cushion. It is remarkable what that does for a stone bench.",
  note: (n: number): string => (n ? `joiner, orders waiting: ${n}` : "joiner"),
};
const de: typeof en = {
  first: (a) => `${a} eröffnet eine Tischlerei. Der erste Tisch hat vier Beine, und drei davon sind sich einig.`, heir: (a) => `${a} übernimmt die Tischlerei, samt einer Schublade, die noch nie jemand aufbekommen hat.`,
  piece: { bed: "ein richtiges Bett", dresser: "eine Kommode", rocker: "ein Schaukelstuhl", bench: "eine Eckbank", cradle: "eine Wiege", shelf: "ein Regal" }, crooked: (x) => `${x} (selbst gebaut, schief)`, inHouse: (L) => `Möbel: ${L.join(", ")}`,
  made: {
    bed: [(h, a) => `${h} hat ein neues Bett von ${a}. Es knarrt nicht, und das macht nachts alle nervös.`, (h, a) => `${a} trägt ein Bett hinein, wieder hinaus, hängt die Tür aus und trägt es hinein. ${h} ist jetzt zufrieden.`],
    dresser: [(h, a) => `Eine Kommode von ${a} steht jetzt hier: ${h}. Die guten Teller sind eingezogen und dürfen angesehen werden.`, (h, a) => `${h} besitzt eine Kommode mit Geheimfach. ${a} hat allen erzählt, wo es ist.`],
    rocker: [(h, a) => `${a} liefert einen Schaukelstuhl. Für ${h} gibt es jetzt eine Liste, wer wann darin sitzen darf.`, (h, a) => `${h}: Ein Schaukelstuhl von ${a} schaukelt still vor sich hin. Das ist die Katze.`],
    bench: [(h, a) => `${h} bekommt eine Eckbank von ${a}. Wer in der Mitte sitzt, bleibt, bis alle fertig sind.`, (h, a) => `Eine Bank aus der Werkstatt von ${a} geht jetzt um die Ecke, wie geplant. Zu bewundern hier: ${h}.`],
    cradle: [(h, a) => `${a} hat eine Wiege gebaut, mit geschnitztem Mond. Das Kind (${h}) bevorzugt den Wäschekorb.`, (h, a) => `Eine Wiege kommt an: ${h}. ${a} hat sie den ganzen Weg geschaukelt, aus Gewohnheit.`],
    shelf: [(h, a) => `${h} hat ein Regal von ${a}. Es ist gerade. Leute kommen mit Murmeln, um das zu sehen.`, (h, a) => `${a} bringt ein Regal an. Am Abend ist es voll, und niemand weiß, womit. Ort: ${h}.`],
  },
  own: [(a, p) => `Ganz ohne Hilfe gebaut: ${p}. Es steht gerade, und ${a} erwähnt das nur bei jeder Gelegenheit.`, (a, p) => `Wer braucht schon eine Tischlerei? ${p}, gebaut von ${a}, und nur zwei Schrauben sind übrig.`],
  skew: [(a, p) => `Selbst gebaut von ${a}: ${p}. Etwas schief, aber immer in dieselbe Richtung.`, (a, p) => `Auf dem Plan stand: ${p}. Was ${a} gebaut hat, ist damit verwandt, mütterlicherseits.`, (a, p) => `Neu im Haus von ${a}: ${p}, eigene Arbeit. Ein gefalteter Brief unter einem Bein hilft.`],
  crash: [(g, h) => `${g} saß auf dem besten Stuhl von ${h}, als er aufhörte, einer zu sein. Die Suppe ging mit.`, (g, h) => `Am Tisch von ${h} gibt ein Stuhl unter ${g} nach, mitten im Wort „stabil“.`, (g, h) => `Ein Knacken, eine Stille, ein Hut am Boden: ${g} war zu Gast bei ${h}. Es war der gute Stuhl.`],
  motion: { title: "Jeden Stuhl prüfen?", yes: "Zwei müssen probesitzen", no: "Sitzen auf eigene Gefahr", lage: "Ein Stuhl ist unter einem Gast zusammengebrochen. Künftig könnten zwei Leute auf jedem neuen Stuhl probesitzen, bevor er die Werkstatt verlässt." }, motionYes: "Jeder neue Stuhl wird jetzt von zwei Leuten zugleich geprüft. Für die gepolsterten gibt es schon Freiwillige.", motionNo: "Keine Prüfung. Gäste dürfen ein Kissen mitbringen.",
  walk: "geht in die Tischlerei", work: ["hobelt ein Brett, das schon glatt war", "sucht den Bleistift hinter dem Ohr", "leimt, hält fest und darf nicht niesen", "misst zweimal und runzelt einmal die Stirn"], stool: "Im Gasthaus hat ein Hocker ein Bein verloren. Es war sein bestes.", gift: "Die Tischlerei hat einen Wagen herumgeschickt: ein neues Möbelstück für jedes Haus. In manche kommt man jetzt nur noch durchs Fenster.", cushions: "Alle haben ein Kissen bekommen. Erstaunlich, was das aus einer Steinbank macht.",
  note: (n) => (n ? `Tischlerei, offene Bestellungen: ${n}` : "hat die Tischlerei"),
};
const pl: typeof en = {
  first: (a) => `${a} otwiera stolarnię. Pierwszy stół ma cztery nogi, a trzy z nich są tego samego zdania.`, heir: (a) => `${a} przejmuje stolarnię razem z szufladą, której nikt jeszcze nie otworzył.`,
  piece: { bed: "porządne łóżko", dresser: "komoda", rocker: "fotel na biegunach", bench: "ława narożna", cradle: "kołyska", shelf: "półka" }, crooked: (x) => `${x} (własnej roboty, krzywo)`, inHouse: (L) => `Meble: ${L.join(", ")}`,
  made: {
    bed: [(h, a) => `Nowe łóżko, miejsce: ${h}, wykonanie: ${a}. Nie skrzypi, i to nocą wszystkich niepokoi.`, (h, a) => `${a} wnosi łóżko, wynosi, zdejmuje drzwi z zawiasów i wnosi jeszcze raz. Adres: ${h}.`],
    dresser: [(h, a) => `Komoda z warsztatu, który prowadzi ${a}, stoi już na miejscu: ${h}. Wprowadziły się do niej dobre talerze i wolno na nie patrzeć.`, (h, a) => `${h}: jest komoda z tajną skrytką. ${a} mówi każdemu, gdzie ona jest.`],
    rocker: [(h, a) => `${a} przywozi fotel na biegunach. ${h} ma teraz listę, kto i kiedy może w nim siedzieć.`, (h, a) => `${h}: fotel na biegunach, robota: ${a}, kołysze się sam, po cichu. To kot.`],
    bench: [(h, a) => `${h} dostaje ławę narożną, wykonanie: ${a}. Kto siedzi pośrodku, zostaje, aż wszyscy skończą.`, (h, a) => `Ława z warsztatu, który prowadzi ${a}, skręca za róg, tak jak miała. Do podziwiania tutaj: ${h}.`],
    cradle: [(h, a) => `${a} kończy kołyskę z rzeźbionym księżycem. Dziecko (${h}) woli kosz na bieliznę.`, (h, a) => `Przyjeżdża kołyska: ${h}. ${a} kołysze ją przez całą drogę, z przyzwyczajenia.`],
    shelf: [(h, a) => `${h} ma półkę, wykonanie: ${a}. Jest prosta. Ludzie przychodzą z kulkami, żeby to sprawdzić.`, (h, a) => `${a} wiesza półkę. Wieczorem jest pełna i nikt nie wie czego. Miejsce: ${h}.`],
  },
  own: [(a, p) => `Zrobione bez niczyjej pomocy: ${p}. Stoi prosto, a ${a} wspomina o tym tylko przy każdej okazji.`, (a, p) => `Po co komu stolarz? Oto ${p}, robota: ${a}, i zostały tylko dwie śruby.`],
  skew: [(a, p) => `Własna robota, autor: ${a}. Oto ${p}. Trochę krzywo, ale zawsze w tę samą stronę.`, (a, p) => `Na planie było tak: ${p}. To, co buduje ${a}, jest z tym spokrewnione, po kądzieli.`, (a, p) => `Nowość w domu, gdzie mieszka ${a}: ${p}, własnej roboty. Pomaga złożony list pod jedną nogą.`],
  crash: [(g, h) => `Najlepsze krzesło w domu przestaje być krzesłem. Siedzi na nim ${g}, gospodarzem jest ${h}. Zupa też spada.`, (g, h) => `Przy stole, do którego zaprasza ${h}, krzesło poddaje się w połowie słowa „solidne”. Na podłodze: ${g}.`, (g, h) => `Trzask, cisza, kapelusz na podłodze. Gość: ${g}. Gospodarz: ${h}. To było to dobre krzesło.`],
  motion: { title: "Sprawdzać każde krzesło?", yes: "Najpierw siadają dwie osoby", no: "Siadanie na własne ryzyko", lage: "Krzesło załamało się pod gościem. Odtąd na każdym nowym krześle mogłyby najpierw usiąść dwie osoby, zanim opuści ono warsztat." }, motionYes: "Każde nowe krzesło sprawdzają teraz dwie osoby naraz. Do tych z poduszką są już chętni.", motionNo: "Bez prób. Goście mogą przynieść poduszkę.",
  walk: "idzie do stolarni", work: ["hebluje deskę, która już była gładka", "szuka ołówka za uchem", "klei, trzyma i nie może kichnąć", "mierzy dwa razy i marszczy czoło raz"], stool: "W karczmie stołek stracił nogę. To była jego najlepsza noga.", gift: "Stolarnia rozesłała wóz: nowy mebel dla każdego domu. Do niektórych wchodzi się teraz tylko przez okno.", cushions: "Każdy dostał poduszkę. Zadziwiające, co to robi z kamienną ławką.",
  note: (n) => (n ? `prowadzi stolarnię, zamówienia: ${n}` : "prowadzi stolarnię"),
};
export const T = tx({ en, de, pl });
