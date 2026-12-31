// Label tables of the client (seasons, activities, jobs, goods, emotions, god-event buttons, chronicle kinds).
// Job words match server/text/speech.ts (there lower-case for running text, here capitalised for labels).
import { tx } from "../../shared/i18n.ts";
import type { Activity, AgentState, ChronicleEntry, Emotion, GodEvent, Job, Season } from "../../shared/protocol.ts";

const en = {
  season: { spring: "Spring", summer: "Summer", autumn: "Autumn", winter: "Winter" } as Record<Season, string>,
  emotion: {
    calm: "Calm", joy: "Joy", sadness: "Sadness", anger: "Anger", fear: "Fear",
    curious: "Curiosity", love: "Affection", grief: "Grief", shame: "Shame",
  } as Record<Emotion, string>,
  activity: {
    sleeping: "sleeping", walking: "on the way", working: "working", eating: "eating", praying: "praying",
    drinking: "drinking", talking: "talking", trading: "trading", exploring: "exploring", learning: "learning",
    idle: "resting", mourning: "mourning",
  } as Record<Activity, string>,
  jobM: {
    farmer: "Farmer", woodcutter: "Woodcutter", miller: "Miller", baker: "Baker", smith: "Smith",
    priest: "Priest", innkeeper: "Innkeeper", merchant: "Merchant", teacher: "Teacher", scholar: "Scholar",
    child: "Child", elder: "Elder",
    healer: "Healer", hunter: "Hunter", weaver: "Weaver", watchman: "Night watchman", // [Life]
    juggler: "Juggler", philosopher: "Philosopher", mathematician: "Master of reckoning", mystic: "Stargazer", // [Figures]
    charcoaler: "Charcoal burner", miner: "Miner", // [Smithy]
    pilgrim: "Pilgrim", peddler: "Travelling peddler", // [Angel/Demon]
    carpenter: "Carpenter", brickmaker: "Brickmaker", limeburner: "Lime burner", glassmaker: "Glassmaker", // [Economy]
    tanner: "Tanner", forester: "Forester", explorer: "Explorer", shepherd: "Shepherd", potter: "Potter", monk: "Member of the order", brewer: "Brewer", bather: "Bath keeper", // [Development]
  } as Record<Job, string>,
  /** English job words have no feminine forms */
  jobF: {} as Partial<Record<Job, string>>,
  carry: {
    wheat: "wheat", flour: "flour", bread: "bread", wood: "wood", tools: "tools", herbs: "herbs", coins: "coins", ore: "ore", charcoal: "charcoal", // [Smithy]
  } as Record<NonNullable<AgentState["carrying"]>, string>,
  god: [
    { ev: "harvest_fail", label: "Failed harvest", tip: "The harvest fails – share or hoard?" },
    { ev: "harvest_bless", label: "Rich harvest", tip: "A blessed harvest – the fields flourish and the stores fill" },
    { ev: "storm", label: "Storm", tip: "Wind and rain" },
    { ev: "fair_weather", label: "Clear skies", tip: "The storm breaks and the sun returns" },
    { ev: "plague", label: "Plague", tip: "A sickness is going round" },
    { ev: "healing", label: "Healing", tip: "The plague is lifted and the sick recover" },
    { ev: "festival", label: "Festival", tip: "A village festival" },
    { ev: "stranger", label: "Stranger", tip: "A stranger comes to the village" },
    { ev: "new_priest", label: "New priest", tip: "A new priest takes over the church" },
    { ev: "found_purse", label: "Purse", tip: "Someone finds a purse" },
  ] as { ev: GodEvent; label: string; tip: string }[],
  kind: {
    birth: "Birth", death: "Death", event: "Event", discovery: "Discovery", conflict: "Quarrel",
    festival: "Festival", arrival: "Arrival", misc: "Note",
    wesen: "The Being", // [Being]
    love: "Romance", // [Romance]
  } as Record<ChronicleEntry["kind"], string>,
};

const de: typeof en = {
  season: { spring: "Frühling", summer: "Sommer", autumn: "Herbst", winter: "Winter" },
  emotion: {
    calm: "Ruhe", joy: "Freude", sadness: "Traurigkeit", anger: "Wut", fear: "Angst",
    curious: "Neugier", love: "Zuneigung", grief: "Trauer", shame: "Scham",
  },
  activity: {
    sleeping: "schläft", walking: "unterwegs", working: "arbeitet", eating: "isst", praying: "betet",
    drinking: "trinkt", talking: "redet", trading: "handelt", exploring: "erkundet", learning: "lernt",
    idle: "ruht", mourning: "trauert",
  },
  jobM: {
    farmer: "Bauer", woodcutter: "Holzfäller", miller: "Müller", baker: "Bäcker", smith: "Schmied",
    priest: "Pfarrer", innkeeper: "Wirt", merchant: "Händler", teacher: "Lehrer", scholar: "Gelehrter",
    child: "Kind", elder: "Alter",
    healer: "Heiler", hunter: "Jäger", weaver: "Weber", watchman: "Nachtwächter",
    juggler: "Gaukler", philosopher: "Philosoph", mathematician: "Rechenmeister", mystic: "Sterndeuter",
    charcoaler: "Köhler", miner: "Bergmann",
    pilgrim: "Pilger", peddler: "Wanderhändler",
    carpenter: "Zimmermann", brickmaker: "Ziegler", limeburner: "Kalkbrenner", glassmaker: "Glasmacher",
    tanner: "Gerber", forester: "Förster", explorer: "Kundschafter", shepherd: "Hirte", potter: "Töpfer", monk: "Mönch", brewer: "Brauer", bather: "Bader",
  },
  jobF: {
    farmer: "Bäuerin", woodcutter: "Holzfällerin", miller: "Müllerin", baker: "Bäckerin", smith: "Schmiedin",
    priest: "Pfarrerin", innkeeper: "Wirtin", merchant: "Händlerin", teacher: "Lehrerin", scholar: "Gelehrte",
    child: "Kind", elder: "Alte",
    healer: "Heilerin", hunter: "Jägerin", weaver: "Weberin", watchman: "Nachtwächterin",
    juggler: "Gauklerin", philosopher: "Philosophin", mathematician: "Rechenmeisterin", mystic: "Sterndeuterin",
    charcoaler: "Köhlerin", miner: "Bergfrau",
    pilgrim: "Pilgerin", peddler: "Wanderhändlerin",
    carpenter: "Zimmerin", brickmaker: "Zieglerin", limeburner: "Kalkbrennerin", glassmaker: "Glasmacherin",
    tanner: "Gerberin", forester: "Försterin", explorer: "Kundschafterin", shepherd: "Hirtin", potter: "Töpferin", monk: "Nonne", brewer: "Brauerin", bather: "Baderin",
  },
  carry: {
    wheat: "Weizen", flour: "Mehl", bread: "Brot", wood: "Holz", tools: "Werkzeug", herbs: "Kräuter", coins: "Münzen", ore: "Erz", charcoal: "Holzkohle",
  },
  god: [
    { ev: "harvest_fail", label: "Missernte", tip: "Die Ernte fällt aus – teilen oder horten?" },
    { ev: "harvest_bless", label: "Reiche Ernte", tip: "Eine gesegnete Ernte – die Felder gedeihen, die Vorräte füllen sich" },
    { ev: "storm", label: "Unwetter", tip: "Sturm und Regen" },
    { ev: "fair_weather", label: "Klarer Himmel", tip: "Das Unwetter bricht ab, die Sonne kehrt zurück" },
    { ev: "plague", label: "Seuche", tip: "Eine Krankheit geht um" },
    { ev: "healing", label: "Heilung", tip: "Die Seuche weicht, die Kranken genesen" },
    { ev: "festival", label: "Fest", tip: "Ein Dorffest" },
    { ev: "stranger", label: "Fremder", tip: "Ein Fremder kommt ins Dorf" },
    { ev: "new_priest", label: "Neuer Pfarrer", tip: "Ein neuer Pfarrer übernimmt die Kirche" },
    { ev: "found_purse", label: "Geldbörse", tip: "Jemand findet eine Geldbörse" },
  ],
  kind: {
    birth: "Geburt", death: "Tod", event: "Ereignis", discovery: "Entdeckung", conflict: "Streit",
    festival: "Fest", arrival: "Ankunft", misc: "Notiz",
    wesen: "Das Wesen",
    love: "Liebe", // [Romance]
  },
};

const pl: typeof en = {
  season: { spring: "Wiosna", summer: "Lato", autumn: "Jesień", winter: "Zima" },
  emotion: {
    calm: "Spokój", joy: "Radość", sadness: "Smutek", anger: "Gniew", fear: "Strach",
    curious: "Ciekawość", love: "Przywiązanie", grief: "Żal", shame: "Wstyd",
  },
  activity: {
    sleeping: "śpi", walking: "w drodze", working: "pracuje", eating: "je", praying: "modli się",
    drinking: "pije", talking: "rozmawia", trading: "handluje", exploring: "bada okolicę", learning: "uczy się",
    idle: "odpoczywa", mourning: "opłakuje",
  },
  jobM: {
    farmer: "Rolnik", woodcutter: "Drwal", miller: "Młynarz", baker: "Piekarz", smith: "Kowal",
    priest: "Pastor", innkeeper: "Karczmarz", merchant: "Kupiec", teacher: "Nauczyciel", scholar: "Uczony",
    child: "Dziecko", elder: "Starzec",
    healer: "Uzdrowiciel", hunter: "Myśliwy", weaver: "Tkacz", watchman: "Nocny stróż",
    juggler: "Żongler", philosopher: "Filozof", mathematician: "Mistrz rachunku", mystic: "Gwiazdarz",
    charcoaler: "Węglarz", miner: "Górnik",
    pilgrim: "Pielgrzym", peddler: "Wędrowny handlarz",
    carpenter: "Cieśla", brickmaker: "Cegielnik", limeburner: "Wapiennik", glassmaker: "Szklarz",
    tanner: "Garbarz", forester: "Leśniczy", explorer: "Zwiadowca", shepherd: "Pasterz", potter: "Garncarz", monk: "Mnich", brewer: "Piwowar", bather: "Łaziebny",
  },
  jobF: {
    farmer: "Rolniczka", woodcutter: "Drwalka", miller: "Młynarka", baker: "Piekarka", smith: "Kowalka",
    priest: "Pastorka", innkeeper: "Karczmarka", merchant: "Kupcowa", teacher: "Nauczycielka", scholar: "Uczona",
    child: "Dziecko", elder: "Staruszka",
    healer: "Uzdrowicielka", hunter: "Myśliwa", weaver: "Tkaczka", watchman: "Nocna stróżka",
    juggler: "Żonglerka", philosopher: "Filozofka", mathematician: "Mistrzyni rachunku", mystic: "Gwiazdarka",
    charcoaler: "Węglarka", miner: "Górniczka",
    pilgrim: "Pielgrzymka", peddler: "Wędrowna handlarka",
    carpenter: "Cieślowa", brickmaker: "Cegielniczka", limeburner: "Wapienniczka", glassmaker: "Szklarka",
    tanner: "Garbarka", forester: "Leśniczyni", explorer: "Zwiadowczyni", shepherd: "Pasterka", potter: "Garncarka", monk: "Mniszka", brewer: "Piwowarka", bather: "Łaziebna",
  },
  carry: {
    wheat: "pszenica", flour: "mąka", bread: "chleb", wood: "drewno", tools: "narzędzia", herbs: "zioła", coins: "monety", ore: "ruda", charcoal: "węgiel drzewny",
  },
  god: [
    { ev: "harvest_fail", label: "Nieurodzaj", tip: "Żniwa nie wypadły – dzielić czy chomikować?" },
    { ev: "harvest_bless", label: "Obfite żniwo", tip: "Błogosławione żniwo – pola się zielenią, zapasy się zapełniają" },
    { ev: "storm", label: "Burza", tip: "Wiatr i deszcz" },
    { ev: "fair_weather", label: "Czyste niebo", tip: "Burza ustaje i wraca słońce" },
    { ev: "plague", label: "Zaraza", tip: "Krąży choroba" },
    { ev: "healing", label: "Uzdrowienie", tip: "Zaraza ustaje, chorzy wracają do zdrowia" },
    { ev: "festival", label: "Festyn", tip: "Wiejski festyn" },
    { ev: "stranger", label: "Obcy", tip: "Obcy przychodzi do wioski" },
    { ev: "new_priest", label: "Nowy pastor", tip: "Nowy pastor obejmuje kościół" },
    { ev: "found_purse", label: "Sakiewka", tip: "Ktoś znajduje sakiewkę" },
  ],
  kind: {
    birth: "Narodziny", death: "Śmierć", event: "Zdarzenie", discovery: "Odkrycie", conflict: "Kłótnia",
    festival: "Festyn", arrival: "Przybycie", misc: "Notatka",
    wesen: "Istota",
    love: "Miłość", // [Romance]
  },
};

export const L = tx({ en, de, pl });

/** all languages' job names, so the search finds a profession whatever language it is typed in */
export const JOB_NAMES = { en, de, pl };
