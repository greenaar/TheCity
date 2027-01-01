// Economy module texts (server/economy.ts): goods names, workshops, work task descriptions, stories, council motions.
import { tx } from "../../shared/i18n.ts";

const lc = (s: string) => s.toLowerCase();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const a = (s: string) => (/^[aeiou]/i.test(s) ? "an " : "a ") + s;

const en = {
  goods: {
    korn: "Grain", mehl: "Flour", brot: "Bread", fleisch: "Meat", fisch: "Fish", gemuese: "Vegetables & berries", kaese: "Cheese",
    holz: "Wood", bretter: "Planks", stein: "Stone", lehm: "Clay", sand: "Sand", ziegel: "Brick", kalk: "Lime", glas: "Glass",
    wolle: "Wool", flachs: "Flax", tuch: "Cloth", holzkohle: "Charcoal", erz: "Ore", eisen: "Iron", werkzeug: "Tools", naegel: "Nails", spiesse: "Spears", leder: "Leather", obst: "Fruit", mus: "Preserves & cider", keramik: "Pottery", honig: "Honey", bier: "Beer",
  } as Record<string, string>,
  /** "30 planks, 20 stone" */
  items: (xs: { n: number; name: string }[]) => xs.map((x) => `${x.n} ${lc(x.name)}`).join(", "),

  ws: {
    brickworks: { name: "Brickworks", desc: "Bricks make houses firm and fireproof." },
    limekiln: { name: "Lime Kiln", desc: "Lime gives mortar for stone walls." },
    glassworks: { name: "Glassworks", desc: "Glass brings light into the parlours." },
  } as Record<string, { name: string; desc: string }>,
  wsMotion: (name: string, costTxt: string, taler: number) => ({
    title: `Should the village build ${a(lc(name))}?`,
    yes: `The ${lc(name)} will be built (${costTxt} and ${taler} coins)`,
    no: "We can manage without",
  }),
  wsLage: (pop: number, desc: string, stock: string, treasury: number) => `The village has ${pop} inhabitants. ${desc} In store: ${stock}. Treasury: ${treasury} coins.`,
  wsSoon: (name: string) => `The ${lc(name)} will soon stand.`,
  wsWhenReady: (name: string) => `As soon as the building materials are together, the ${lc(name)} will be built.`,
  wsWaiting: (name: string, missing: string[]) => `The ${lc(name)} still lacks ${missing.map(lc).join(" and ")}.`,
  wsBuilt: (name: string, jobId: string, label: string) => `The ${lc(name)} is built. Now the village needs ${a(label)}.`,
  wsStateBuilt: "built",
  wsStateDecided: "approved",

  // ------------------------------------------------------------ stories
  rotting: (n: number) => `On ${n} fields the ripe grain has stood too long – it begins to rot because there are too few hands for the harvest.`,
  firstSowing: (name: string) => `${name} has sown the first field of the year – the seed grain lies in the earth.`,
  firstHarvestEver: (name: string) => `Harvest time! ${name} has reaped the first field – the sheaves go to the mill, and soon there will be fresh bread.`,
  harvestBegins: (name: string) => `The harvest has begun: ${name} brings in the first sheaves of the year.`,
  porridgeAgain: "Porridge again – nothing else for days.",
  first: {
    mehl: (name: string) => `${name} has ground the first grain of this village into flour at the mill.`,
    brot: (name: string) => `There is a smell of fresh bread: ${name} has baked the first loaves from the village's own flour.`,
    bretter: (name: string) => `${name} saws the first planks in the saw pit – timber for new houses.`,
    ziegel: (name: string) => `The first fired bricks from the brickworks: ${name} has taken them out of the kiln.`,
    kalk: (name: string) => `${name} has burnt lime for the first time – now there is mortar for sturdy walls.`,
    glas: (name: string) => `Glass in the village! ${name} has drawn the first pane at the glassworks.`,
  } as Record<string, (name: string) => string>,
  breadShortageFlour: "The shelves in the bakery stay empty: there is no flour. People are eating porridge from unground grain again.",
  breadShortage: "No more bread – the last flour in the bakery has been baked.",
  grainSold: (n: string, q: number, c: number) => `The barns hold more than the village can eat until the next harvest. ${n} sends ${q} bushels of grain to the neighbours, and ${c} coins come back.`,
  toolShortage: (n: number) => `Tool shortage: ${n} people are working with broken tools or none at all – scythes, axes and hoes are missing, and work goes slowly.`,
  harvestBad: (korn: number, per: number, lost: number) => `Bad harvest: only ${korn} bushels of grain, barely ${per} per head${lost > 200 ? ` – ${lost} have spoiled in the fields` : ""}. The winter will be hard.`,
  harvestGood: (korn: number, gemuese: number) => `A rich harvest: ${korn} bushels of grain and ${gemuese} baskets of turnips and cabbage. The stores are full.`,
  harvestNormal: (korn: number, gemuese: number, lost: number) => `The harvest is in: ${korn} bushels of grain, ${gemuese} baskets of turnips and cabbage${lost > 200 ? `; ${lost} bushels have rotted` : ""}.`,

  // ------------------------------------------------------------ retraining
  retrainAsk: (have: number, oldJob: string, want: number, newJob: string, name: string, sex: "f" | "m") =>
    `${have} villagers work as ${oldJob}, but only about ${want} are needed. The village is short of ${newJob} work. ${name} (${oldJob}) is thinking about retraining. What does ${sex === "f" ? "she" : "he"} do?`,
  retrainYes: (newJob: string) => `retrain and become ${a(newJob)} – the village needs it, the old work hardly pays any more`,
  retrainNo: (oldJob: string) => `stay ${a(oldJob)}, even if there is little work`,
  retrainRemember: (newJob: string, oldJob: string) => `I have retrained: I am now ${a(newJob)} instead of ${a(oldJob)}.`,
  retrainStory: (name: string, oldJob: string, newJob: string, sex: "f" | "m") =>
    `${name} puts down the work as ${a(oldJob)} – there are enough of those in the village – and retrains: ${sex === "f" ? "she" : "he"} becomes ${a(newJob)}.`,

  // ------------------------------------------------------------ dashboard
  shortFood: (days: number) => `Food lasts only ${days} days`,
  shortBread: "Bread is scarce",
  shortTools: (n: number) => `Tools missing (${n} ordered)`,
  shortWanted: (good: string, n: number) => `${good}: ${n} wanted`,
  shortJob: (job: string) => `${cap(job)} needed`,

  // ------------------------------------------------------------ work tasks
  task: {
    millWalk: "goes to the mill", millSweep: "sweeps the mill and mends sacks",
    millGrind: ["grinds grain into flour", "pours grain into the millstones", "bags fresh flour"],
    breadWalk: "carries bread to the market", breadSell: "sells bread at the market",
    bakeWalk: "goes into the bakehouse", bakeDo: ["kneads dough in the bakehouse", "bakes bread in the oven", "slides loaves into the oven"],
    woodWalk: "goes into the forest", woodDo: ["fells trees", "chops logs and trims off the branches", "saws logs into pieces"],
    fellWalk: "goes to cut timber", fellDo: "fells a spruce for beams",
    joinWalk: "goes to the workshop", joinDo: "joins beams and roof battens",
    sawWalk: "goes to the saw pit", sawDo: ["saws logs into planks", "cuts boards in the saw pit", "planes boards"],
    loomWalk: "goes to the loom", weaveLinen: "weaves linen from flax", weaveWool: "weaves woollen cloth at the loom",
    stableWalk: "goes into the stable", shear: "shears the sheep", stableDo: ["milks the cows and makes cheese", "mucks out the stable and milks", "churns butter and presses cheese"],
    stonesWalk: "goes out to the field", stonesDo: "picks stones from the field",
    helpWalk: "helps in the field", fieldWalk: "goes out to the field",
    crop: { korn: "grain", gemuese: "turnips and cabbage", flachs: "flax" } as Record<string, string>,
    plough: ["ploughs the field behind the ox", "ploughs and harrows the field"],
    sowVeg: "plants turnips and cabbage", sow: (what: string) => `sows ${what}`,
    weed: "weeds between the stalks",
    reap: ["mows grain with the scythe", "binds sheaves", "threshes grain in the field"], harvest: (what: string) => `harvests ${what}`,
    clayWalk: "goes to dig clay", clayDo: "digs clay at the riverbank",
    brickWalk: "goes to the brickworks", brickDo: ["moulds bricks in wooden forms", "fires bricks in the kiln", "stacks raw bricks to dry"],
    limeWalk: "goes to the lime kiln", limeDo: ["burns limestone in the kiln", "slakes burnt lime", "layers limestone and wood"],
    sandWalk: "goes to fetch sand", sandDo: "shovels pale sand at the riverbank",
    glassWalk: "goes to the glassworks", glassDo: ["melts glass in the pot furnace", "blows glass on the pipe", "draws out window glass"],
    quarryWalk: "goes to break stones", quarryDo: "breaks stones on the hillside",
  },
};

const de: typeof en = {
  goods: {
    korn: "Korn", mehl: "Mehl", brot: "Brot", fleisch: "Fleisch", fisch: "Fisch", gemuese: "Gemüse & Beeren", kaese: "Käse",
    holz: "Holz", bretter: "Bretter", stein: "Stein", lehm: "Lehm", sand: "Sand", ziegel: "Ziegel", kalk: "Kalk", glas: "Glas",
    wolle: "Wolle", flachs: "Flachs", tuch: "Tuch", holzkohle: "Holzkohle", erz: "Erz", eisen: "Eisen", werkzeug: "Werkzeug", naegel: "Nägel", spiesse: "Spieße", leder: "Leder", obst: "Obst", mus: "Mus & Most", keramik: "Töpferwaren", honig: "Honig", bier: "Bier",
  },
  items: (xs) => xs.map((x) => `${x.n} ${x.name}`).join(", "),

  ws: {
    brickworks: { name: "Ziegelei", desc: "Ziegel machen Häuser fest und feuersicher." },
    limekiln: { name: "Kalkbrennerei", desc: "Kalk gibt Mörtel für Steinmauern." },
    glassworks: { name: "Glashütte", desc: "Glas bringt Licht in die Stuben." },
  },
  wsMotion: (name, costTxt, taler) => ({
    title: `Soll das Dorf eine ${name} bauen?`,
    yes: `Die ${name} wird gebaut (${costTxt} und ${taler} Taler)`,
    no: "Man kommt ohne aus",
  }),
  wsLage: (pop, desc, stock, treasury) => `Das Dorf zählt ${pop} Einwohner. ${desc} Im Lager: ${stock}. Kasse: ${treasury} Taler.`,
  wsSoon: (name) => `Die ${name} steht bald.`,
  wsWhenReady: (name) => `Sobald die Baustoffe beisammen sind, wird die ${name} errichtet.`,
  wsWaiting: (name, missing) => `Für die ${name} fehlt es noch an ${missing.join(" und ")}.`,
  wsBuilt: (name, jobId) => `Die ${name} ist gebaut. Jetzt braucht das Dorf ${jobId === "brickmaker" ? "einen Ziegler" : jobId === "limeburner" ? "einen Kalkbrenner" : "einen Glasmacher"}.`,
  wsStateBuilt: "steht",
  wsStateDecided: "beschlossen",

  rotting: (n) => `Auf ${n} Äckern steht das reife Korn zu lange – es beginnt zu faulen, weil zu wenige Hände bei der Ernte sind.`,
  firstSowing: (name) => `${name} hat den ersten Acker des Jahres bestellt – das Saatkorn liegt in der Erde.`,
  firstHarvestEver: (name) => `Erntezeit! ${name} hat das erste Feld abgeerntet – die Garben fahren zur Mühle, bald gibt es frisches Brot.`,
  harvestBegins: (name) => `Die Ernte hat begonnen: ${name} bringt die ersten Garben des Jahres ein.`,
  porridgeAgain: "Schon wieder nur Brei – seit Tagen nichts anderes.",
  first: {
    mehl: (name) => `${name} hat in der Mühle das erste Korn dieses Dorfes zu Mehl gemahlen.`,
    brot: (name) => `Es duftet nach frischem Brot: ${name} hat aus dem eigenen Mehl die ersten Laibe gebacken.`,
    bretter: (name) => `${name} sägt in der Sägegrube die ersten Bretter – Bauholz für neue Häuser.`,
    ziegel: (name) => `Die ersten gebrannten Ziegel aus der Ziegelei: ${name} hat sie aus dem Ofen geholt.`,
    kalk: (name) => `${name} hat zum ersten Mal Kalk gebrannt – nun gibt es Mörtel für feste Mauern.`,
    glas: (name) => `Glas im Dorf! ${name} hat in der Glashütte die erste Scheibe gezogen.`,
  },
  breadShortageFlour: "In der Bäckerei bleiben die Regale leer: Es fehlt an Mehl. Die Leute essen wieder Brei aus ungemahlenem Korn.",
  breadShortage: "Kein Brot mehr – in der Bäckerei ist das letzte Mehl verbacken.",
  grainSold: (n, q, c) => `In den Scheunen liegt mehr, als das Dorf bis zur nächsten Ernte essen kann. ${n} schickt ${q} Scheffel Korn zu den Nachbarn, und ${c} Taler kommen zurück.`,
  toolShortage: (n) => `Werkzeugmangel: ${n} Leute arbeiten mit zerbrochenem Gerät oder ganz ohne – Sensen, Äxte und Hacken fehlen, die Arbeit geht nur schleppend voran.`,
  harvestBad: (korn, per, lost) => `Schlechte Ernte: nur ${korn} Scheffel Korn, kaum ${per} je Kopf${lost > 200 ? ` – ${lost} sind auf den Äckern verdorben` : ""}. Der Winter wird hart.`,
  harvestGood: (korn, gemuese) => `Eine reiche Ernte: ${korn} Scheffel Korn und ${gemuese} Körbe Rüben und Kohl. Die Speicher sind voll.`,
  harvestNormal: (korn, gemuese, lost) => `Die Ernte ist eingebracht: ${korn} Scheffel Korn, ${gemuese} Körbe Rüben und Kohl${lost > 200 ? `; ${lost} Scheffel sind verfault` : ""}.`,

  retrainAsk: (have, oldJob, want, newJob, name, sex) =>
    `Im Dorf gibt es ${have} ${oldJob}-Leute, gebraucht werden nur etwa ${want}. Es fehlt an ${newJob}-Arbeit. ${name} (${oldJob}) überlegt, umzulernen. Was tut ${sex === "f" ? "sie" : "er"}?`,
  retrainYes: (newJob) => `umlernen und ${newJob} werden – das Dorf braucht es, die alte Arbeit bringt kaum noch etwas`,
  retrainNo: (oldJob) => `${oldJob} bleiben, auch wenn es wenig Arbeit gibt`,
  retrainRemember: (newJob, oldJob) => `Habe umgelernt: Ich bin jetzt ${newJob} statt ${oldJob}.`,
  retrainStory: (name, oldJob, newJob, sex) =>
    `${name} legt die Arbeit als ${oldJob} nieder – davon gibt es im Dorf genug – und lernt um: ${sex === "f" ? "sie" : "er"} wird ${newJob}.`,

  shortFood: (days) => `Nahrung reicht nur ${days} Tage`,
  shortBread: "Brot knapp",
  shortTools: (n) => `Werkzeug fehlt (${n} bestellt)`,
  shortWanted: (good, n) => `${good}: ${n} gefragt`,
  shortJob: (job) => `${job} fehlt`,

  task: {
    millWalk: "geht zur Mühle", millSweep: "fegt die Mühle und flickt Säcke",
    millGrind: ["mahlt Korn zu Mehl", "schüttet Korn in den Mahlgang", "sackt frisches Mehl ab"],
    breadWalk: "trägt Brot zum Markt", breadSell: "verkauft Brot am Markt",
    bakeWalk: "geht in die Backstube", bakeDo: ["knetet Teig in der Backstube", "backt Brot im Ofen", "schiebt Brote in den Ofen"],
    woodWalk: "geht in den Wald", woodDo: ["fällt Bäume", "schlägt Stämme und entastet sie", "sägt Stämme in Stücke"],
    fellWalk: "geht Bauholz schlagen", fellDo: "fällt eine Fichte für Balken",
    joinWalk: "geht zur Werkstatt", joinDo: "zimmert Balken und Dachlatten",
    sawWalk: "geht zur Sägegrube", sawDo: ["sägt Stämme zu Brettern", "schneidet Bretter in der Sägegrube", "hobelt Bretter"],
    loomWalk: "geht an den Webstuhl", weaveLinen: "webt Leinen aus Flachs", weaveWool: "webt Wolltuch am Webstuhl",
    stableWalk: "geht in den Stall", shear: "schert die Schafe", stableDo: ["melkt die Kühe und macht Käse", "mistet den Stall aus und melkt", "rührt Butter und presst Käse"],
    stonesWalk: "geht auf den Acker", stonesDo: "liest Steine vom Acker",
    helpWalk: "hilft auf dem Acker", fieldWalk: "geht auf den Acker",
    crop: { korn: "Korn", gemuese: "Rüben und Kohl", flachs: "Flachs" },
    plough: ["pflügt den Acker hinter dem Ochsen", "pflügt und eggt den Acker"],
    sowVeg: "setzt Rüben und Kohl", sow: (what) => `sät ${what} aus`,
    weed: "jätet Unkraut zwischen den Halmen",
    reap: ["mäht Korn mit der Sense", "bindet Garben", "drischt Korn auf dem Feld"], harvest: (what) => `erntet ${what}`,
    clayWalk: "geht Lehm stechen", clayDo: "sticht Lehm am Ufer",
    brickWalk: "geht zur Ziegelei", brickDo: ["streicht Ziegel in Holzformen", "brennt Ziegel im Ofen", "schichtet Rohlinge zum Trocknen"],
    limeWalk: "geht zum Kalkofen", limeDo: ["brennt Kalkstein im Ofen", "löscht gebrannten Kalk", "schichtet Kalkstein und Holz"],
    sandWalk: "geht Sand holen", sandDo: "schaufelt hellen Sand am Flussufer",
    glassWalk: "geht zur Glashütte", glassDo: ["schmilzt Glas im Hafenofen", "bläst Glas an der Pfeife", "streckt Fensterglas"],
    quarryWalk: "geht Steine brechen", quarryDo: "bricht Steine am Hang",
  },
};

const plN = (n: number, one: string, few: string, many: string) => (n === 1 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many);

const pl: typeof en = {
  goods: {
    korn: "Zboże", mehl: "Mąka", brot: "Chleb", fleisch: "Mięso", fisch: "Ryba", gemuese: "Warzywa i jagody", kaese: "Ser",
    holz: "Drewno", bretter: "Deski", stein: "Kamień", lehm: "Glina", sand: "Piasek", ziegel: "Cegła", kalk: "Wapno", glas: "Szkło",
    wolle: "Wełna", flachs: "Len", tuch: "Sukno", holzkohle: "Węgiel drzewny", erz: "Ruda", eisen: "Żelazo", werkzeug: "Narzędzia", naegel: "Gwoździe", spiesse: "Włócznie", leder: "Skóra", obst: "Owoce", mus: "Powidła i cydr", keramik: "Garncarstwo", honig: "Miód", bier: "Piwo",
  },
  items: (xs) => xs.map((x) => `${x.n} ${x.name}`).join(", "),

  ws: {
    brickworks: { name: "Cegielnia", desc: "Cegły umacniają domy i chronią przed ogniem." },
    limekiln: { name: "Wapiennik", desc: "Wapno daje zaprawę do murów z kamienia." },
    glassworks: { name: "Huta szkła", desc: "Szkło wpuszcza światło do izb." },
  },
  wsMotion: (name, costTxt, taler) => ({
    title: `Czy wieś ma zbudować: ${name}?`,
    yes: `Powstanie: ${name} (${costTxt} i ${taler} ${plN(taler, "talar", "talary", "talarów")})`,
    no: "Obejdziemy się bez tego",
  }),
  wsLage: (pop, desc, stock, treasury) => `Wieś liczy ${pop} mieszkańców. ${desc} W spichlerzu: ${stock}. Skarbiec: ${treasury} ${plN(treasury, "talar", "talary", "talarów")}.`,
  wsSoon: (name) => `${name} wkrótce stanie.`,
  wsWhenReady: (name) => `Gdy tylko zbierze się materiał budowlany, rozpocznie się budowa: ${name}.`,
  wsWaiting: (name, missing) => `${name} – wciąż brakuje: ${missing.map((m) => m.toLowerCase()).join(" i ")}.`,
  wsBuilt: (name, _jobId, label) => `${name} stoi już. Teraz wieś potrzebuje: ${label}.`,
  wsStateBuilt: "gotowe",
  wsStateDecided: "uchwalone",

  rotting: (n) => `Na ${n} polach dojrzałe zboże stoi zbyt długo – zaczyna gnić, bo przy żniwach brakuje rąk.`,
  firstSowing: (name) => `Pierwsze pole w tym roku obsiane przez ${name} – ziarno leży w ziemi.`,
  firstHarvestEver: (name) => `Czas żniw! Pierwsze pole ścięte przez ${name} – snopy jadą do młyna, wkrótce będzie świeży chleb.`,
  harvestBegins: (name) => `Żniwa się zaczęły: ${name} przynosi pierwsze snopy roku.`,
  porridgeAgain: "Znów sama kasza – od dni nic innego.",
  first: {
    mehl: (name) => `${name} w młynie zmiela pierwsze ziarno tej wsi na mąkę.`,
    brot: (name) => `Pachnie świeżym chlebem: pierwsze bochenki z własnej mąki wsi – dzieło: ${name}.`,
    bretter: (name) => `${name} piłuje w dole pilarskim pierwsze deski – drewno na nowe domy.`,
    ziegel: (name) => `Pierwsze wypalone cegły z cegielni – wyjęte z pieca przez ${name}.`,
    kalk: (name) => `Po raz pierwszy wypalono wapno (${name}) – jest zaprawa do mocnych murów.`,
    glas: (name) => `Szkło we wsi! Pierwsza szyba z huty – dzieło: ${name}.`,
  } as Record<string, (name: string) => string>,
  breadShortageFlour: "W piekarni półki pozostają puste: brakuje mąki. Ludzie znów jedzą kaszę z niemielonego ziarna.",
  breadShortage: "Nie ma już chleba – w piekarni zużyto ostatnią mąkę.",
  grainSold: (n, q, c) => `W stodołach leży więcej, niż wioska zje do następnych żniw. ${n} wysyła sąsiadom ${q} ${plN(q, "korzec", "korce", "korców")} zboża, a do kasy trafia ${c} ${plN(c, "talar", "talary", "talarów")}.`,
  toolShortage: (n) => `Brak narzędzi – ze zepsutym sprzętem albo bez niego pracuje: ${n} ${plN(n, "osoba", "osoby", "osób")}. Brakuje kos, siekier i motyk, praca idzie wolno.`,
  harvestBad: (korn, per, lost) => `Złe żniwa: tylko ${korn} ${plN(korn, "korzec", "korce", "korców")} zboża, ledwie ${per} na głowę${lost > 200 ? ` – ${lost} zgniło na polach` : ""}. Zima będzie ciężka.`,
  harvestGood: (korn, gemuese) => `Obfite żniwa: ${korn} ${plN(korn, "korzec", "korce", "korców")} zboża i ${gemuese} ${plN(gemuese, "kosz", "kosze", "koszy")} rzepy i kapusty. Spichlerze pełne.`,
  harvestNormal: (korn, gemuese, lost) => `Żniwa zebrane: ${korn} ${plN(korn, "korzec", "korce", "korców")} zboża, ${gemuese} ${plN(gemuese, "kosz", "kosze", "koszy")} rzepy i kapusty${lost > 200 ? `; ${lost} ${plN(lost, "korzec", "korce", "korców")} zgniło` : ""}.`,

  retrainAsk: (have, oldJob, want, newJob, name, sex) =>
    `We wsi jest ${have} ${plN(have, "osoba", "osoby", "osób")} pracujących jako ${oldJob}, a potrzeba tylko około ${want}. Brakuje pracy: ${newJob}. ${name} (${oldJob}) rozważa przekwalifikowanie. Co ${sex === "f" ? "ona" : "on"} robi?`,
  retrainYes: (newJob) => `przekwalifikować się: ${newJob} – wieś tego potrzebuje, stara praca prawie nic już nie daje`,
  retrainNo: (oldJob) => `zostać przy: ${oldJob}, choćby pracy było mało`,
  retrainRemember: (newJob, oldJob) => `Przekwalifikowano się: teraz ${newJob}, a nie ${oldJob}.`,
  retrainStory: (name, oldJob, newJob, sex) =>
    `${name} porzuca pracę (${oldJob}) – takich we wsi nie brakuje – i się przekwalifikowuje: ${sex === "f" ? "została" : "został"} ${newJob}.`,

  shortFood: (days) => `Jedzenia starczy tylko na ${days} ${plN(days, "dzień", "dni", "dni")}`,
  shortBread: "Chleba brakuje",
  shortTools: (n) => `Brak narzędzi (zamówiono: ${n})`,
  shortWanted: (good, n) => `${good}: ${n} poszukiwane`,
  shortJob: (job) => `Brakuje: ${job}`,

  task: {
    millWalk: "idzie do młyna", millSweep: "zamiata młyn i łata worki",
    millGrind: ["miele ziarno na mąkę", "wsypuje zboże między kamienie młyńskie", "pakuje świeżą mąkę do worków"],
    breadWalk: "niesie chleb na targ", breadSell: "sprzedaje chleb na targu",
    bakeWalk: "idzie do piekarni", bakeDo: ["zagniata ciasto w piekarni", "piecze chleb w piecu", "wsuwa bochenki do pieca"],
    woodWalk: "idzie do lasu", woodDo: ["wycina drzewa", "rąbie kłody i obcina gałęzie", "piłuje kłody na kawałki"],
    fellWalk: "idzie ścinać drewno na budulec", fellDo: "wycina świerk na belki",
    joinWalk: "idzie do warsztatu", joinDo: "łączy belki i łaty dachowe",
    sawWalk: "idzie do dołu pilarskiego", sawDo: ["piłuje kłody na deski", "tnie deski w dole pilarskim", "struga deski"],
    loomWalk: "idzie do krosien", weaveLinen: "tka płótno z lnu", weaveWool: "tka sukno z wełny na krosnach",
    stableWalk: "idzie do obory", shear: "strzyże owce", stableDo: ["doi krowy i robi ser", "sprząta oborę i doi", "ubija masło i prasuje ser"],
    stonesWalk: "idzie na pole", stonesDo: "zbiera kamienie z pola",
    helpWalk: "pomaga na polu", fieldWalk: "idzie na pole",
    crop: { korn: "zboże", gemuese: "rzepę i kapustę", flachs: "len" } as Record<string, string>,
    plough: ["orze pole za wołem", "orze i bronuje pole"],
    sowVeg: "sadzi rzepę i kapustę", sow: (what) => `sieje ${what}`,
    weed: "pleni chwasty między łodygami",
    reap: ["kosi zboże kosą", "wiąże snopy", "młóci zboże na polu"], harvest: (what) => `zbiera ${what}`,
    clayWalk: "idzie kopać glinę", clayDo: "kopie glinę nad brzegiem rzeki",
    brickWalk: "idzie do cegielni", brickDo: ["formuje cegły w drewnianych formach", "wypala cegły w piecu", "układa surowe cegły do wyschnięcia"],
    limeWalk: "idzie do wapiennika", limeDo: ["wypala wapień w piecu", "gasi wypalone wapno", "układa wapień z drewnem"],
    sandWalk: "idzie po piasek", sandDo: "przerzuca jasny piasek nad brzegiem rzeki",
    glassWalk: "idzie do huty szkła", glassDo: ["topi szkło w piecu", "dmucha szkło na rurce", "wyciąga szkło na szyby"],
    quarryWalk: "idzie łamać kamienie", quarryDo: "łamie kamienie na zboczu",
  },
};

export const T = tx({ en, de, pl });
