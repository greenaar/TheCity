// Texts of the bushes (server/straucher.ts), per language.
import { tx } from "../../shared/i18n.ts";
import type { BushKind } from "../../shared/bushes.ts";
type M = { title: string; yes: string; no: string; lage: string };
const en = {
  walk: { berry: "goes to pick berries", herb: "goes to gather healing leaves", leaf: "goes to cut leaves for the animals", rod: "goes to cut rods" } as Record<BushKind, string>,
  pick: { berry: ["picks berries: one for the basket, one for the way", "reaches for the berry at the very back", "argues with a thorn"], herb: ["rubs a leaf and smells it", "picks only every third sprig, as one should", "ties small bundles"], leaf: ["cuts leaves and shakes out the beetles", "hangs bundles of leaves over the shoulder"], rod: ["cuts long, straight rods", "bends a rod and nods", "ties up willow and broom"] } as Record<BushKind, string[]>,
  child: ["has a blue mouth and an empty basket", "counts the berries and loses count at eleven", "has found the best bush and tells nobody", "crawls into the bush because the good ones are in there"],
  first: (a: string): string => `${a} comes home with a full basket. The bushes outside bear, and nobody has sown them.`,
  news: {
    berry: [(a: string) => `${a} brings home a basket of berries and says it was only half full to begin with.`, (a: string) => `Berry cake at ${a}'s. The scratches on both arms are shown to every guest.`],
    herb: [(a: string) => `${a} has hung bundles of healing leaves under the roof. The whole house smells of being well.`, (a: string) => `The jars at the healer's are fuller, thanks to ${a} and a bush nobody had looked at before.`],
    leaf: [(a: string) => `${a} dries leaves for the winter. One cow has already asked about it.`, (a: string) => `A cart of green leaves goes past, and somewhere below it is ${a}.`],
    rod: [(a: string) => `${a} has cut willow and broom. By evening there is a new broom in front of three doors.`, (a: string) => `${a} sits among rods and starts a basket. It will be a basket or a hat.`],
  } as Record<BushKind, ((a: string) => string)[]>,
  hay: [(n: number): string => `Dried leaves hang under every barn roof (${n} bundles). More animals than usual may stay through the winter.`, (n: number): string => `The farms count their leaf hay: ${n} bundles. The sheep count too, in their way.`],
  worms: ["Grey webs hang over the bushes, and in them it crawls. There will be few berries this year.", "The caterpillars have come before the baskets: whole bushes stand bare in the middle of spring.", "It rustles in the bushes without any wind. That is thousands of small mouths."],
  motion: (c: number): M => ({ title: `Nest boxes for the tits, for ${c} coins?`, yes: "Yes, let the birds do the work", no: "No, next year it will be better", lage: "Caterpillars have eaten the bushes bare. A pair of tits feeds its young with ten thousand of them." }),
  motionYes: "Nest boxes hang on every second tree. The tits inspect them like people buying a house.", motionNo: "The caterpillars have had no further questions.",
  moths: "In the evening hundreds of white moths dance over the bushes. It looks lovely. It is not a good sign.", rich: "What a berry year! The branches lie on the ground, and all the children have blue hands.",
};
const de: typeof en = {
  walk: { berry: "geht Beeren pflücken", herb: "geht Heilblätter sammeln", leaf: "geht Laub für die Tiere schneiden", rod: "geht Ruten schneiden" },
  pick: { berry: ["pflückt Beeren: eine in den Korb, eine auf den Weg", "angelt nach der Beere ganz hinten", "streitet mit einem Dorn"], herb: ["zerreibt ein Blatt und riecht daran", "nimmt nur jeden dritten Zweig, wie es sich gehört", "bindet kleine Bündel"], leaf: ["schneidet Laub und schüttelt die Käfer heraus", "hängt sich Laubbündel über die Schulter"], rod: ["schneidet lange, gerade Ruten", "biegt eine Rute und nickt", "bindet Weide und Ginster zusammen"] },
  child: ["hat einen blauen Mund und einen leeren Korb", "zählt die Beeren und verzählt sich bei elf", "hat den besten Strauch gefunden und verrät ihn nicht", "kriecht in den Strauch, weil die guten innen hängen"],
  first: (a) => `${a} kommt mit einem vollen Korb nach Hause. Die Sträucher draußen tragen, und niemand hat sie gesät.`,
  news: {
    berry: [(a) => `${a} bringt einen Korb Beeren heim und behauptet, er sei von Anfang an nur halb voll gewesen.`, (a) => `Beerenkuchen bei ${a}. Die Kratzer an beiden Armen bekommen alle Gäste gezeigt.`],
    herb: [(a) => `${a} hat Bündel mit Heilblättern unters Dach gehängt. Das ganze Haus riecht nach Gesundwerden.`, (a) => `Die Gläser mit den Heilkräutern sind voller, dank ${a} und einem Strauch, den vorher niemand beachtet hat.`],
    leaf: [(a) => `${a} trocknet Laub für den Winter. Eine Kuh hat sich schon danach erkundigt.`, (a) => `Ein Karren grünes Laub fährt vorbei, und irgendwo darunter geht ${a}.`],
    rod: [(a) => `${a} hat Weide und Ginster geschnitten. Am Abend steht vor drei Türen ein neuer Besen.`, (a) => `${a} sitzt zwischen Ruten und fängt einen Korb an. Es wird ein Korb oder ein Hut.`],
  },
  hay: [(n) => `Unter jedem Scheunendach hängt getrocknetes Laub (${n} Bündel). Es können mehr Tiere als sonst über den Winter bleiben.`, (n) => `Die Höfe zählen ihr Laubheu: ${n} Bündel. Die Schafe zählen auf ihre Art mit.`],
  worms: ["Graue Gespinste hängen über den Sträuchern, und darin krabbelt es. Beeren gibt es dieses Jahr wenige.", "Die Raupen waren vor den Körben da: Mitten im Frühling stehen ganze Sträucher kahl.", "Es raschelt in den Sträuchern, ganz ohne Wind. Das sind Tausende kleine Münder."],
  motion: (c) => ({ title: `Nistkästen für die Meisen, für ${c} Taler?`, yes: "Ja, sollen die Vögel die Arbeit machen", no: "Nein, nächstes Jahr wird es besser", lage: "Raupen haben die Sträucher kahl gefressen. Ein Meisenpaar füttert seine Jungen mit zehntausend davon." }),
  motionYes: "An jedem zweiten Baum hängt ein Nistkasten. Die Meisen besichtigen sie wie Leute, die ein Haus kaufen.", motionNo: "Die Raupen hatten keine weiteren Fragen.",
  moths: "Am Abend tanzen Hunderte weiße Falter über den Sträuchern. Es sieht wunderschön aus. Ein gutes Zeichen ist es nicht.", rich: "Was für ein Beerenjahr! Die Zweige liegen am Boden, und alle Kinder haben blaue Hände.",
};
const pl: typeof en = {
  walk: { berry: "idzie zbierać jagody", herb: "idzie po lecznicze liście", leaf: "idzie ciąć liście dla zwierząt", rod: "idzie ciąć witki" },
  pick: { berry: ["zbiera jagody: jedna do koszyka, jedna na drogę", "sięga po jagodę na samym końcu", "kłóci się z cierniem"], herb: ["rozciera liść i wącha", "bierze tylko co trzecią gałązkę, jak należy", "wiąże małe pęczki"], leaf: ["ścina liście i wytrząsa z nich żuki", "zarzuca na ramię pęki liści"], rod: ["ścina długie, proste witki", "zgina witkę i kiwa głową", "wiąże wiklinę i żarnowiec"] },
  child: ["ma niebieską buzię i pusty koszyk", "liczy jagody i gubi się przy jedenastu", "zna najlepszy krzak i nikomu go nie zdradzi", "włazi w krzak, bo te dobre są w środku"],
  first: (a) => `${a} wraca do domu z pełnym koszem. Krzewy za wsią owocują, a nikt ich nie siał.`,
  news: {
    berry: [(a) => `${a} przynosi kosz jagód i twierdzi, że od początku był w połowie pusty.`, (a) => `Ciasto z jagodami, piecze ${a}. Każdy gość musi obejrzeć zadrapania na obu rękach.`],
    herb: [(a) => `${a} wiesza pod dachem pęczki leczniczych liści. Cały dom pachnie zdrowiem.`, (a) => `Słoje z ziołami są pełniejsze. Pomogli: ${a} i krzak, na który nikt dotąd nie patrzył.`],
    leaf: [(a) => `${a} suszy liście na zimę. Jedna krowa już o nie pytała.`, (a) => `Przejeżdża wóz zielonych liści, a gdzieś pod nimi idzie ${a}.`],
    rod: [(a) => `${a} ścina wiklinę i żarnowiec. Wieczorem przed trzema drzwiami stoi nowa miotła.`, (a) => `${a} siedzi wśród witek i zaczyna kosz. Będzie z tego kosz albo kapelusz.`],
  },
  hay: [(n) => `Pod dachem każdej stodoły wiszą suszone liście (pęków: ${n}). Zimę przetrwa więcej zwierząt niż zwykle.`, (n) => `Gospodarstwa liczą siano z liści, pęków: ${n}. Owce też liczą, po swojemu.`],
  worms: ["Na krzewach wiszą szare pajęczyny, a w nich coś pełza. Jagód będzie w tym roku mało.", "Gąsienice były szybsze niż koszyki: w środku wiosny całe krzewy stoją łyse.", "W krzakach szeleści, choć nie ma wiatru. To tysiące małych pyszczków."],
  motion: (c) => ({ title: `Budki lęgowe dla sikorek? Koszt w talarach: ${c}.`, yes: "Tak, niech ptaki zrobią to za nas", no: "Nie, za rok będzie lepiej", lage: "Gąsienice ogołociły krzewy. Para sikorek karmi nimi młode: zjadają dziesięć tysięcy." }),
  motionYes: "Na co drugim drzewie wisi budka. Sikorki oglądają je jak ludzie, którzy kupują dom.", motionNo: "Gąsienice nie miały dalszych pytań.",
  moths: "Wieczorem nad krzewami tańczą setki białych motyli. Wygląda to pięknie. Dobry znak to nie jest.", rich: "Co za rok na jagody! Gałęzie leżą na ziemi, a wszystkie dzieci mają niebieskie ręce.",
};
export const T = tx({ en, de, pl });
