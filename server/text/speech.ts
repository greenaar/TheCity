// Names, job/emotion/season words and template-based small talk, per language.
import { tx } from "../../shared/i18n.ts";
import type { Emotion, Season } from "../../shared/protocol.ts";

type Tone = "pos" | "neg" | "angry" | "afraid";
type Topic =
  | "greeting" | "weather" | "work" | "food" | "faith" | "gossip" | "discovery"
  | "grief" | "feelings" | "stranger" | "festival" | "purse" | "fear" | "habit";
type Lines = Partial<Record<Tone, string[]>> & { any?: string[]; love?: string[] };

const en = {
  male: [
    "John", "William", "Thomas", "Richard", "Robert", "Henry", "Walter", "Hugh", "Geoffrey", "Roger",
    "Simon", "Peter", "Edmund", "Edward", "Alan", "Gilbert", "Ralph", "Nicholas", "Stephen", "Martin",
    "Adam", "Oswald", "Godfrey", "Baldwin", "Osbert", "Piers", "Giles", "Leonard", "Jasper", "Benedict",
  ],
  female: [
    "Alice", "Joan", "Agnes", "Margaret", "Katherine", "Eleanor", "Matilda", "Isabel", "Cecily", "Edith",
    "Emma", "Maud", "Beatrice", "Avice", "Joanna", "Alys", "Ela", "Rose", "Helen", "Anne",
    "Mary", "Elizabeth", "Margery", "Sybil", "Christine", "Philippa", "Juliana", "Ursula", "Hawise", "Lena",
  ],
  strangerSurnames: ["Fletcher", "Archer", "Fuller", "Baxter", "Thatcher", "Wright", "Tanner", "Hollis", "Marsh", "Ward"],
  /** family names of the founding houses */
  houseSurnames: [
    "Berger", "Hunter", "Miller", "Smith", "Wagner", "Bower", "Fisher", "Weaver", "Brandon", "Leach",
    "Moss", "Hoffer", "Groves", "Stone", "Winter", "Cooper", "Eggar", "Pickard", "Reed", "Holt",
    "Kern", "Long",
  ],
  season: { spring: "spring", summer: "summer", autumn: "autumn", winter: "winter" } as Record<Season, string>,
  job: {
    farmer: "farmer", woodcutter: "woodcutter", miller: "miller", baker: "baker", smith: "smith",
    priest: "priest", innkeeper: "innkeeper", merchant: "merchant", teacher: "teacher", scholar: "scholar",
    child: "child", elder: "elder",
    healer: "healer", hunter: "hunter", weaver: "weaver", watchman: "night watchman",
    juggler: "juggler", philosopher: "philosopher", mathematician: "master of reckoning", mystic: "stargazer",
    charcoaler: "charcoal burner", miner: "miner",
    pilgrim: "pilgrim", peddler: "travelling peddler",
    carpenter: "carpenter", brickmaker: "brickmaker", limeburner: "lime burner", glassmaker: "glassmaker",
    tanner: "tanner", forester: "forester", explorer: "explorer", shepherd: "shepherd", potter: "potter", monk: "member of the order", brewer: "brewer", bather: "bath keeper",
  } as Record<string, string>,
  /** feminine overrides (empty: English job words have no gender) */
  jobF: {} as Record<string, string>,
  /** masculine overrides */
  jobM: {} as Record<string, string>,
  emotion: {
    calm: "calm", joy: "cheerful", sadness: "sad", anger: "angry", fear: "afraid",
    curious: "curious", love: "in love", grief: "grieving", shame: "ashamed",
  } as Record<Emotion, string>,
  fallbackThird: "him",
  fallbackNews: "nothing new.",
  fallbackJob: "farmer",
  /** small-talk templates; {L} listener, {T} third person, {N} news, {S} season, {J} speaker's job */
  say: {
    greeting: {
      pos: ["Good day, {L}!", "Well met, {L}, good to see you.", "Hello {L}, how are you?", "Morning, {L}!"],
      neg: ["Oh, {L}... hello.", "Hello {L}. Not a good day."],
      angry: ["What do you want, {L}?", "{L}. I have no time."],
      afraid: ["{L}! You startled me.", "Oh, it's you, {L}."],
    },
    weather: {
      pos: ["What a glorious {S} this year!", "In this weather everything grows by itself.", "Can you smell that? {S} is here."],
      neg: ["This {S} weighs on the mind.", "Grey on grey, like my heart."],
      angry: ["This weather will drive me mad!", "Another one of these dreary {S} days."],
      afraid: ["I don't like the look of the sky.", "I think something is brewing."],
    },
    work: {
      pos: ["The work is going well.", "Things are running smoothly today, {L}, truly.", "As a {J} you are never bored."],
      neg: ["The work just won't go today.", "My back aches from all the toil."],
      angry: ["I toil and toil, and for what?", "If one more person meddles..."],
      afraid: ["If this goes on, it won't be enough.", "I'm afraid I won't manage."],
    },
    food: {
      pos: ["The baker has fresh bread today.", "The stores look good.", "Stew tonight!"],
      neg: ["I've barely eaten since yesterday.", "My stomach is growling, {L}."],
      angry: ["Who is hoarding the grain again?", "The prices at the Jug are robbery!"],
      afraid: ["What if the winter gets too long?", "Will the grain last until the next harvest?"],
    },
    faith: {
      pos: ["The priest preached beautifully.", "I pray every evening, it gives me peace.", "God means well by us."],
      neg: ["I no longer know what is right.", "I should go to confession again."],
      angry: ["The priest should mind his own business!", "Prayer doesn't fill a plate."],
      afraid: ["Could this be a punishment from God?", "I have sinned, {L}..."],
    },
    gossip: {
      any: ["Have you heard? {N}", "Between us, {L}: {N}", "They say {N}", "Do you know yet? {N}"],
    },
    discovery: {
      any: ["Imagine this: {N}", "I tried it out: {N}", "You must know this: {N}"],
    },
    grief: {
      any: ["I miss {T} so much.", "Since {T} is gone, everything is empty.", "May {T} rest in peace."],
    },
    feelings: {
      pos: ["I'm simply in a good mood today!", "Life is beautiful, {L}.", "I'm so curious what comes next.", "Honestly, I feel lighter than I have in weeks."],
      neg: ["My heart is heavy.", "I don't know what's wrong with me either.", "Nobody really asks how I am, {L}.", "Lately I feel empty, as if I'm only going through the motions."],
      angry: ["I've had enough, {L}!", "Just leave me alone.", "It makes me furious how things are going."],
      afraid: ["I can't sleep at night.", "Something is wrong, I can feel it.", "I have a bad feeling about the days ahead."],
      love: ["I can't stop thinking about {T}.", "{T} is on my mind all day, {L}.", "Do you think {T} feels the same way about me?", "When {T} smiles at me, the whole day turns bright."],
    },
    habit: {
      any: ["Have you noticed? {T} {N}.", "{T} {N}, you know.", "Between us: {T} {N}."],
    },
    stranger: {
      pos: ["The newcomer seems quite nice.", "A new face does the village good."],
      neg: ["The stranger looks so sad."],
      angry: ["What does the stranger want here?", "I wouldn't trust the newcomer an inch."],
      afraid: ["I lock the door at night now.", "Where might they have come from?"],
    },
    festival: {
      any: ["To the village! Cheers!", "We haven't had a festival like this in ages!", "Dance with me, {L}!", "Another jug, innkeeper!"],
    },
    purse: {
      any: ["Did you lose something, {L}?", "I found something there...", "What would you do if you found money?"],
    },
    fear: {
      any: ["Let's hope it doesn't strike us.", "Stay healthy, {L}.", "I'm afraid for the children."],
    },
  } as Record<Topic, Lines>,
};

const de: typeof en = {
  male: [
    "Johann", "Friedrich", "Karl", "Heinrich", "Wilhelm", "Georg", "Ludwig", "Anton", "Josef", "Franz",
    "Konrad", "Matthias", "Peter", "Paul", "Jakob", "Michael", "Martin", "Lorenz", "Kaspar", "Benedikt",
    "Valentin", "Sebastian", "Albert", "Emil", "Otto", "Hermann", "Alois", "Xaver", "Leonhard", "Simon",
  ],
  female: [
    "Anna", "Maria", "Elisabeth", "Margarethe", "Katharina", "Barbara", "Magdalena", "Theresia", "Sophie", "Luise",
    "Agnes", "Rosa", "Franziska", "Helene", "Klara", "Johanna", "Gertrud", "Ottilie", "Walburga", "Christine",
    "Regina", "Veronika", "Hedwig", "Mathilde", "Emma", "Ida", "Paula", "Cäcilia", "Afra", "Lena",
  ],
  strangerSurnames: ["Lindner", "Vogt", "Haller", "Reiter", "Falk", "Kranz", "Seidl", "Wolf", "Ambros", "Thaler"],
  houseSurnames: [
    "Berger", "Huber", "Maier", "Schmid", "Wagner", "Bauer", "Fischer", "Weber", "Brandl", "Lechner",
    "Moser", "Hofer", "Gruber", "Steiner", "Winkler", "Kofler", "Egger", "Pichler", "Riedl", "Holzer",
    "Kern", "Lang",
  ],
  season: { spring: "Frühling", summer: "Sommer", autumn: "Herbst", winter: "Winter" },
  job: {
    farmer: "Bauer", woodcutter: "Holzfäller", miller: "Müller", baker: "Bäcker", smith: "Schmied",
    priest: "Pfarrer", innkeeper: "Wirt", merchant: "Händler", teacher: "Lehrer", scholar: "Gelehrter",
    child: "Kind", elder: "Altenteiler",
    healer: "Heiler", hunter: "Jäger", weaver: "Weber", watchman: "Nachtwächter",
    juggler: "Gaukler", philosopher: "Philosoph", mathematician: "Rechenmeister", mystic: "Sterndeuterin",
    charcoaler: "Köhler", miner: "Bergmann",
    pilgrim: "Pilger", peddler: "Wanderhändler",
    carpenter: "Zimmermann", brickmaker: "Ziegler", limeburner: "Kalkbrenner", glassmaker: "Glasmacher",
    tanner: "Gerber", forester: "Förster", explorer: "Kundschafter", shepherd: "Hirte", potter: "Töpfer", monk: "Mönch", brewer: "Brauer", bather: "Bader",
  },
  jobF: {
    farmer: "Bäuerin", woodcutter: "Holzfällerin", miller: "Müllerin", baker: "Bäckerin", smith: "Schmiedin",
    priest: "Pfarrerin", innkeeper: "Wirtin", merchant: "Händlerin", teacher: "Lehrerin", scholar: "Gelehrte",
    elder: "Altenteilerin", healer: "Heilerin", hunter: "Jägerin", weaver: "Weberin", watchman: "Nachtwächterin",
    juggler: "Gauklerin", philosopher: "Philosophin", mathematician: "Rechenmeisterin",
    charcoaler: "Köhlerin", miner: "Bergfrau",
    pilgrim: "Pilgerin", peddler: "Wanderhändlerin",
    carpenter: "Zimmerin", brickmaker: "Zieglerin", limeburner: "Kalkbrennerin", glassmaker: "Glasmacherin",
    tanner: "Gerberin", forester: "Försterin", explorer: "Kundschafterin", shepherd: "Hirtin", potter: "Töpferin", monk: "Nonne", brewer: "Brauerin", bather: "Baderin",
  },
  jobM: { mystic: "Sterndeuter" },
  emotion: {
    calm: "ruhig", joy: "fröhlich", sadness: "traurig", anger: "wütend", fear: "ängstlich",
    curious: "neugierig", love: "verliebt", grief: "trauernd", shame: "beschämt",
  },
  fallbackThird: "ihn",
  fallbackNews: "nichts Neues.",
  fallbackJob: "Bauer",
  say: {
    greeting: {
      pos: ["Grüß dich, {L}!", "Servus {L}, schön dich zu sehen.", "Na {L}, wie geht's?", "Guten Tag, {L}!"],
      neg: ["Ach, {L}… grüß dich.", "Hallo {L}. Kein guter Tag heute."],
      angry: ["Was willst du, {L}?", "{L}. Ich hab keine Zeit."],
      afraid: ["{L}! Hast du mich erschreckt.", "Ach du bist's, {L}."],
    },
    weather: {
      pos: ["Herrlicher {S} dieses Jahr!", "Bei dem Wetter wächst alles von allein.", "Riechst du das? Der {S} ist da."],
      neg: ["Dieser {S} drückt aufs Gemüt.", "Grau in grau, wie mein Herz."],
      angry: ["Das Wetter macht mich noch wahnsinnig!", "Schon wieder so ein {S}stag."],
      afraid: ["Der Himmel gefällt mir nicht.", "Ich glaub, da zieht was auf."],
    },
    work: {
      pos: ["Die Arbeit geht gut voran.", "Heute läuft's {L}, wirklich.", "Als {J} hat man nie Langeweile."],
      neg: ["Die Arbeit will heute nicht.", "Mir tut der Rücken weh vom Schuften."],
      angry: ["Ich schufte und schufte, und wofür?", "Wenn mir noch einer reinredet…"],
      afraid: ["Wenn das so weitergeht, reicht es nicht.", "Ich hab Angst, dass ich's nicht schaffe."],
    },
    food: {
      pos: ["Die Bäckerin hat heute frisches Brot.", "Die Vorräte sehen gut aus.", "Heut Abend gibt's Eintopf!"],
      neg: ["Ich hab seit gestern kaum was gegessen.", "Der Magen knurrt, {L}."],
      angry: ["Wer hortet denn da wieder das Korn?", "Die Preise beim Krug sind Wucher!"],
      afraid: ["Was, wenn der Winter zu lang wird?", "Reicht das Korn bis zur nächsten Ernte?"],
    },
    faith: {
      pos: ["Der Pfarrer hat schön gepredigt.", "Ich bete jeden Abend, das gibt mir Ruhe.", "Gott meint es gut mit uns."],
      neg: ["Ich weiß nicht mehr, was richtig ist.", "Ich sollte mal wieder zur Beichte."],
      angry: ["Der Pfarrer soll sich um seinen Kram kümmern!", "Beten füllt keinen Teller."],
      afraid: ["Ob das eine Strafe Gottes ist?", "Ich hab gesündigt, {L}…"],
    },
    gossip: {
      any: ["Hast du schon gehört? {N}", "Unter uns, {L}: {N}", "Man sagt, {N}", "Weißt du's schon? {N}"],
    },
    discovery: {
      any: ["Stell dir vor, {N}", "Ich hab's ausprobiert: {N}", "Das musst du wissen: {N}"],
    },
    grief: {
      any: ["Ich vermisse {T} so sehr.", "Seit {T} fort ist, ist alles leer.", "Möge {T} in Frieden ruhen."],
    },
    feelings: {
      pos: ["Ich bin heut einfach gut gelaunt!", "Das Leben ist schön, {L}.", "Ich bin so neugierig, was noch kommt.", "Ehrlich gesagt fühle ich mich leichter als seit Wochen."],
      neg: ["Mir ist schwer ums Herz.", "Ich weiß auch nicht, was mit mir los ist.", "Keiner fragt richtig, wie es mir geht, {L}.", "In letzter Zeit fühle ich mich leer, als ob ich nur noch funktioniere."],
      angry: ["Mir reicht's, {L}!", "Lass mich bloß in Ruhe.", "Dass alles so läuft, macht mich wütend."],
      afraid: ["Ich kann nachts nicht schlafen.", "Irgendwas stimmt nicht, ich spür's.", "Ich habe ein schlechtes Gefühl für die nächsten Tage."],
      love: ["Ich kann an nichts anderes denken als an {T}.", "{T} geht mir den ganzen Tag nicht aus dem Kopf, {L}.", "Meinst du, {T} empfindet auch so für mich?", "Wenn {T} mich anlächelt, wird der ganze Tag hell."],
    },
    habit: {
      any: ["Ist dir aufgefallen? {T} {N}.", "{T} {N}, weißt du.", "Unter uns: {T} {N}."],
    },
    stranger: {
      pos: ["Der Neue scheint ganz nett zu sein.", "Ein neues Gesicht tut dem Dorf gut."],
      neg: ["Der Fremde schaut so traurig drein."],
      angry: ["Was will der Fremde hier?", "Dem Neuen trau ich nicht über den Weg."],
      afraid: ["Ich schließ jetzt nachts die Tür ab.", "Woher kommt der wohl?"],
    },
    festival: {
      any: ["Auf das Dorf! Prost!", "So ein Fest hatten wir lang nicht!", "Tanz mit mir, {L}!", "Noch ein Krug, Wirt!"],
    },
    purse: {
      any: ["Hast du was verloren, {L}?", "Ich hab da was gefunden…", "Was würdest du tun, wenn du Geld findest?"],
    },
    fear: {
      any: ["Hoffentlich trifft's uns nicht.", "Bleib gesund, {L}.", "Ich hab Angst um die Kinder."],
    },
  },
};

const pl: typeof en = {
  male: [
    "Jan", "Wojciech", "Piotr", "Stanisław", "Andrzej", "Tomasz", "Jerzy", "Mikołaj", "Marcin", "Kazimierz",
    "Szymon", "Łukasz", "Paweł", "Krzysztof", "Maciej", "Jakub", "Wacław", "Bartłomiej", "Florian", "Ambroży",
    "Adam", "Kacper", "Feliks", "Hieronim", "Ignacy", "Franciszek", "Antoni", "Leon", "Walenty", "Benedykt",
  ],
  female: [
    "Anna", "Małgorzata", "Agnieszka", "Katarzyna", "Barbara", "Zofia", "Jadwiga", "Elżbieta", "Dorota", "Helena",
    "Maria", "Magdalena", "Joanna", "Urszula", "Ewa", "Krystyna", "Regina", "Weronika", "Hedwiga", "Cecylia",
    "Gertruda", "Zuzanna", "Łucja", "Agata", "Otylia", "Klara", "Julia", "Teresa", "Aleksandra", "Lena",
  ],
  strangerSurnames: ["Kowalczyk", "Łucki", "Sowa", "Bednarz", "Krawiec", "Wiśniewski", "Tkacz", "Szewc", "Mróz", "Wolski"],
  houseSurnames: [
    "Nowak", "Kowalski", "Wójcik", "Lewandowski", "Zieliński", "Szymański", "Dąbrowski", "Kozłowski", "Jankowski", "Mazur",
    "Krawczyk", "Piątek", "Sikora", "Baran", "Duda", "Pawlak", "Michalski", "Król", "Kubiak", "Sokół",
    "Wróbel", "Lis",
  ],
  season: { spring: "wiosna", summer: "lato", autumn: "jesień", winter: "zima" },
  job: {
    farmer: "rolnik", woodcutter: "drwal", miller: "młynarz", baker: "piekarz", smith: "kowal",
    priest: "ksiądz", innkeeper: "karczmarz", merchant: "kupiec", teacher: "nauczyciel", scholar: "uczony",
    child: "dziecko", elder: "emeryt",
    healer: "uzdrowiciel", hunter: "myśliwy", weaver: "tkacz", watchman: "stróż nocny",
    juggler: "żongler", philosopher: "filozof", mathematician: "mistrz rachunków", mystic: "astrolog",
    charcoaler: "węglarz", miner: "górnik",
    pilgrim: "pielgrzym", peddler: "wędrowny handlarz",
    carpenter: "cieśla", brickmaker: "cegielnik", limeburner: "wapiennik", glassmaker: "szklarz",
    tanner: "garbarz", forester: "leśniczy", explorer: "zwiadowca", shepherd: "pasterz", potter: "garncarz", monk: "mnich", brewer: "piwowar", bather: "łaziebny",
  },
  jobF: {
    farmer: "rolniczka", woodcutter: "drwalka", miller: "młynarka", baker: "piekarka", smith: "kowalka",
    priest: "ksiądz", innkeeper: "karczmarka", merchant: "kupcowa", teacher: "nauczycielka", scholar: "uczona",
    elder: "emerytka", healer: "uzdrowicielka", hunter: "myśliwa", weaver: "tkaczka", watchman: "stróżka nocna",
    juggler: "żonglerka", philosopher: "filozofka", mathematician: "mistrzyni rachunków",
    charcoaler: "węglarka", miner: "górniczka",
    pilgrim: "pielgrzymka", peddler: "wędrowna handlarka",
    carpenter: "cieśla", brickmaker: "cegielniczka", limeburner: "wapienniczka", glassmaker: "szklarka",
    tanner: "garbarka", forester: "leśniczyni", explorer: "zwiadowczyni", shepherd: "pasterka", potter: "garncarka", monk: "mniszka", brewer: "piwowarka", bather: "łaziebna",
  },
  jobM: { mystic: "astrolog" },
  emotion: {
    calm: "spokojny", joy: "wesoły", sadness: "smutny", anger: "rozgniewany", fear: "przestraszony",
    curious: "ciekawy", love: "zakochany", grief: "pogrążony w żałobie", shame: "zawstydzony",
  },
  fallbackThird: "niego",
  fallbackNews: "nic nowego.",
  fallbackJob: "rolnik",
  say: {
    greeting: {
      pos: ["Dzień dobry, {L}!", "Witaj, {L}, miło cię widzieć.", "Hej {L}, jak się masz?", "Dzień dobry, {L}!"],
      neg: ["Ach, {L}… witaj.", "Witaj {L}. Dziś nie jest dobry dzień."],
      angry: ["Czego chcesz, {L}?", "{L}. Nie mam czasu."],
      afraid: ["{L}! Wystraszyłeś mnie.", "Ach, to ty, {L}."],
    },
    weather: {
      pos: ["Cudowna {S} w tym roku!", "Przy takiej pogodzie wszystko rośnie samo.", "Czujesz ten zapach? Przyszła {S}."],
      neg: ["Ta {S} ciąży na duszy.", "Szaro, jak w moim sercu."],
      angry: ["Ta pogoda doprowadzi mnie do szału!", "Znowu jeden z tych ponurych dni, {S}."],
      afraid: ["Niebo mi się nie podoba.", "Chyba coś się szykuje."],
    },
    work: {
      pos: ["Praca idzie dobrze.", "Dziś wszystko idzie gładko, {L}, naprawdę.", "Jako {J} nigdy się nie nudzisz."],
      neg: ["Dziś praca mi nie idzie.", "Plecy bolą od harówki."],
      angry: ["Haruję i haruję, a po co?", "Jeśli jeszcze ktoś mi będzie przeszkadzał…"],
      afraid: ["Jeśli tak dalej pójdzie, nie wystarczy.", "Boję się, że sobie nie poradzę."],
    },
    food: {
      pos: ["Piekarz ma dziś świeży chleb.", "Zapasy wyglądają dobrze.", "Dziś wieczorem gulasz!"],
      neg: ["Prawie nic nie jadłem od wczoraj.", "Brzuch mi burczy, {L}."],
      angry: ["Kto znowu chowa zboże?", "Ceny w karczmie to zdzierstwo!"],
      afraid: ["A co, jeśli zima będzie za długa?", "Czy zboże wystarczy do następnych żniw?"],
    },
    faith: {
      pos: ["Ksiądz pięknie dziś kazał.", "Modlę się każdego wieczora, to daje mi spokój.", "Bóg nam życzy dobrze."],
      neg: ["Już nie wiem, co jest słuszne.", "Powinienem znowu pójść do spowiedzi."],
      angry: ["Ksiądz niech się zajmie swoimi sprawami!", "Modlitwa nie napełnia miski."],
      afraid: ["Czy to kara Boża?", "Zgrzeszyłem, {L}…"],
    },
    gossip: {
      any: ["Słyszałeś? {N}", "Między nami, {L}: {N}", "Mówią, że {N}", "Już wiesz? {N}"],
    },
    discovery: {
      any: ["Wyobraź sobie: {N}", "Wypróbowałem: {N}", "Musisz to wiedzieć: {N}"],
    },
    grief: {
      any: ["Tak bardzo tęsknię za {T}.", "Odkąd {T} odszedł, wszystko jest puste.", "Niech {T} spoczywa w pokoju."],
    },
    feelings: {
      pos: ["Dziś jestem w świetnym humorze!", "Życie jest piękne, {L}.", "Tak jestem ciekawy, co będzie dalej.", "Szczerze mówiąc, czuję się lżej niż od tygodni."],
      neg: ["Mam ciężko na sercu.", "Sam nie wiem, co się ze mną dzieje.", "Nikt się naprawdę nie pyta, jak się mam, {L}.", "Ostatnio czuję pustkę, jakby życie tylko się toczyło."],
      angry: ["Mam dość, {L}!", "Zostaw mnie w spokoju.", "To, jak wszystko idzie, doprowadza mnie do szału."],
      afraid: ["Nie mogę w nocy spać.", "Coś jest nie tak, czuję to.", "Mam złe przeczucia co do najbliższych dni."],
      love: ["Ciągle myślę o: {T}.", "{T} chodzi mi po głowie cały dzień, {L}.", "Jak myślisz, czy: {T} czuje to samo do mnie?", "Kiedy: {T} się uśmiecha, cały dzień nabiera barw."],
    },
    habit: {
      any: ["Widzisz? {T} {N}.", "{T} {N}, wiesz.", "Między nami: {T} {N}."],
    },
    stranger: {
      pos: ["Przybysz wydaje się miły.", "Nowa twarz dobrze robi wsi."],
      neg: ["Obcy wygląda tak smutno."],
      angry: ["Czego tu chce ten obcy?", "Ani trochę nie ufam temu przybyszowi."],
      afraid: ["Teraz zamykam drzwi na noc.", "Skądże on mógł przyjść?"],
    },
    festival: {
      any: ["Za wieś! Na zdrowie!", "Dawno nie było takiego święta!", "Zatańcz ze mną, {L}!", "Jeszcze dzban, karczmarzu!"],
    },
    purse: {
      any: ["Coś zgubiłeś, {L}?", "Coś tam znalazłem…", "Co byś zrobił, gdybyś znalazł pieniądze?"],
    },
    fear: {
      any: ["Oby nas to nie dotknęło.", "Zdrowia, {L}.", "Boję się o dzieci."],
    },
  },
};

export const T = tx({ en, de, pl });

/** routines a villager is known for (small talk, topic "habit"); the sentence reads "{T} {N}", so these are verb phrases */
export const HABIT = tx({
  en: {
    church: "goes to church every Sunday and sits in the front row",
    nochurch: "has not set foot in church for years",
    inn: "sits at the inn every evening, one jug after another",
    solitary: "keeps to the house and avoids company",
    river: "walks out alone to the river every evening",
    dawn: "is up before dawn, every single day",
    coins: "counts the coins twice before going to bed",
    bolt: "bolts the door at dusk and checks it twice",
  },
  de: {
    church: "geht jeden Sonntag in die Kirche und sitzt ganz vorne",
    nochurch: "hat seit Jahren keinen Fuß mehr in die Kirche gesetzt",
    inn: "sitzt jeden Abend im Wirtshaus, Krug um Krug",
    solitary: "bleibt im Haus und meidet jede Gesellschaft",
    river: "geht jeden Abend allein zum Fluss hinaus",
    dawn: "ist jeden Tag schon vor Sonnenaufgang auf den Beinen",
    coins: "zählt vor dem Schlafen die Münzen zweimal nach",
    bolt: "verriegelt die Tür bei Einbruch der Dunkelheit und prüft sie zweimal",
  },
  pl: {
    church: "chodzi co niedzielę do kościoła i siedzi w pierwszym rzędzie",
    nochurch: "od lat nie bywa w kościele",
    inn: "siedzi co wieczór w karczmie, kufel za kuflem",
    solitary: "trzyma się z dala od ludzi i unika towarzystwa",
    river: "co wieczór chodzi sam nad rzekę",
    dawn: "wstaje przed świtem, każdego dnia",
    coins: "przelicza monety dwa razy przed snem",
    bolt: "na zmierzchu zasuwa drzwi i sprawdza je dwa razy",
  },
});
