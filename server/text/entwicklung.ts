// Text of server/entwicklung.ts (eras, major projects, apprentices, travelling visitors and trade, town charter), per language.
import { tx } from "../../shared/i18n.ts";

type Kind = "haendler" | "gelehrter" | "geselle";
const an = (w: string) => (/^[aeiou]/i.test(w) ? "an" : "a");
const heEn = (f: boolean): string => (f ? "she" : "he");
const heDe = (f: boolean): string => (f ? "sie" : "er");
const mayorEn = { m: "Mayor", f: "Mayor" };
const mayorDe = { m: "Bürgermeister", f: "Bürgermeisterin" };
const lcEn = (the: string) => the.replace(/^The /, "the ");
const datDe = (the: string) => the.replace(/^(Der|Die|Das) /, (m) => (m === "Der " ? "dem " : m === "Die " ? "der " : "dem "));
const lcDe = (the: string) => the.replace(/^(Der|Die|Das) /, (m) => m.toLowerCase());

const en = {
  /** goods of the village store as they are named in sentences */
  goods: {
    korn: "grain", gemuese: "vegetables", brot: "bread", mehl: "flour", tuch: "cloth", wolle: "wool", werkzeug: "tools", naegel: "nails", spiesse: "spears",
    glas: "glass", ziegel: "bricks", kalk: "lime", leder: "leather", keramik: "pottery", honig: "honey", bier: "beer", mus: "preserves", obst: "fruit", fleisch: "meat", bretter: "boards", holzkohle: "charcoal", holz: "wood", kaese: "cheese", eisen: "iron", stein: "stone",
  } as Record<string, string>,
  /** singular of countable goods (for "1 spear") */
  goodsOne: { spiesse: "spear", naegel: "nail", ziegel: "brick", bretter: "board", werkzeug: "tool" } as Record<string, string>,
  origins: ["from the south", "from the salt road", "from the city on the river", "over the eastern pass", "from the wine country", "from the coast", "from the hill country", "from the bishop's seat"],
  hofNames: ["New Farm", "Meadow Farm", "Linden Farm", "Sunny Farm", "Birch Farm", "Brook Farm", "Oak Farm", "Clearing Farm"],
  luxuries: ["a piece of Flemish cloth", "pepper and cloves", "a copper kettle", "coloured ribbons", "a steel knife", "glass beads", "a pouch of salt"],
  tannerWork: ["lays hides in the tanning pit", "scrapes hides at the tanner's beam", "fulls leather"],
  he: heEn,
  /** feminine form of a masculine job label (English has none) */
  femaleJob: (m: string) => m,
  /** "The new school" -> "the new school" (running text) */
  lcThe: lcEn,
  /** the same where the sentence needs the dative (no difference in English) */
  datThe: lcEn,
  mayor: mayorEn,
  elder: { m: "Elder", f: "Elder" },
  offices: {
    schreiber: { m: "Town Clerk", f: "Town Clerk" },
    marktvogt: { m: "Market Bailiff", f: "Market Bailiff" },
    buettel: { m: "Beadle", f: "Beadle" },
  } as Record<string, { m: string; f: string }>,
  envoy: "Envoy of the liege lord",
  nothing: "–",

  // ---- eras, discoveries
  eraDawns: (name: string, desc: string) => `A new era dawns: the ${name}. ${desc} The old shake their heads, the young can hardly wait.`,
  eraLog: (name: string) => `New era: **${name}**`,
  discoveryNews: (unlock: string, projs: string[], next: string[]) =>
    `New knowledge opens new paths: ${unlock}.${projs.length ? ` The village council can now deliberate on ${projs.join(" and ")}.` : ""}${next.length ? ` The cleverest already sense more to come (${next.slice(0, 2).join(", ")}).` : ""}`,
  needPop: (n: number) => `${n} inhabitants`,
  needTown: "the town charter",
  needYear: (n: number) => `year ${n}`, needLine: "a railway line that is open", needTeam: "seven young people who can run", needSight: "a theatre or a museum", needCircus: "a visit of the circus", needCows: "two cows", needBrine: "a salt spring", needPhotographer: "a photographer", needRoad: "a longer road", needGravel: "a gravel road", needWinter: "one winter in the village", needDoctor: "a village doctor",
  needTowns: "a neighbour town that is known", needCrew: "a volunteer fire crew", needGoal: "a mine or a hamlet for the railway to go to", needFarBank: "a place on the far bank worth going to", needInland: "a village inland (by the sea there is the lighthouse)", needSea: "a village by the sea", needGreat: "the great work that is going on to be finished", needPieces: "four things worth showing (finds, inventions, wreaths, heirlooms)", needHermit: "somebody who already lives on the mountain", needBand: "a band that would play there", needSpring: "a hot spring that explorers have found", needRiver: "a river near enough to the fields", needSeeds: "seeds of fruit trees, from the wild or from travelling merchants", needPit: "an ore pit that is open", needOrder: "an order that asks for land",
  discoveryLog: (short: string, unlock: string) => `Discovered: **${short}** – ${unlock}`,
  godDiscovery: (name: string, text: string) => `${name} has discovered: ${text}`,

  // ---- council motions
  projectMotion: (p: { what: string; taler: number; mat: string; name: string; treasury: number; benefit: string; by?: string }) => ({
    title: `Shall the village ${p.what} (${p.taler} coins from the treasury${p.mat ? `, plus ${p.mat}` : ""})?`,
    yes: `Building will begin: ${p.name}`,
    no: `No coins to spare for ${p.name}`,
    lage: `The common treasury holds ${p.treasury} coins. Benefit: ${p.benefit}.${p.by ? ` The motion is brought by ${p.by}.` : ""}`,
  }),
  zollMotion: (p: { from: number; to: number; up: boolean; lastYear: number; treasury: number }) => ({
    title: `Shall the market toll on sales to foreign traders ${p.up ? "rise" : "fall"} from ${p.from}% to ${p.to}%?`,
    yes: `The market toll is now ${p.to}%`,
    no: `The market toll stays at ${p.from}%`,
    lage: `Last year the toll brought in ${p.lastYear} coins. The treasury holds ${p.treasury} coins.`,
  }),
  stadtMotion: (p: { fee: number; pop: number; era: string }) => ({
    title: `Shall the village petition the liege lord for a town charter (${p.fee} coins fee)?`,
    yes: "The village becomes a town – with a mayor, a market and a wall",
    no: "It remains a village",
    lage: `The village counts ${p.pop} inhabitants and lives in the ${p.era}. A town has market rights, an elected mayor and may build a wall – but also new offices and quarrels.`,
  }),
  stadtRejected: "The old folk are relieved.",
  stadtGranted: "The charter is requested from the liege lord.",

  // ---- major projects
  projectRejectedLog: (name: string) => `Rejected: ${name}`,
  projectNoFunds: "But the treasury no longer suffices – the building must wait.",
  projectDecidedLog: (name: string, taler: number) => `Decided: **${name}** (${taler} coins)`,
  projectStartLog: (name: string) => `Construction begins: ${name}`,
  projectStarted: (missing: boolean) => `Work begins; communal labour for pay from the treasury.${missing ? " Part of the material is still missing." : ""}`,
  boughtMaterial: (the: string, cost: number) => `For ${lcEn(the)} the council buys missing material from outside (${cost} coins).`,
  communalWork: (a: string, b: string, the: string, pct: number) => `${a} and ${b} are working on ${lcEn(the)} as part of the communal labour (${pct}%).`,
  projectFinished: (the: string, isFields: boolean, benefit: string, extra: string) => `Finished: ${the}${isFields ? " has been laid out" : ""} – ${benefit}.${extra}`,
  finishLog: (name: string, benefit: string) => `Finished: **${name}** – ${benefit}`,
  needTanner: " Now the village needs a tanner.",
  inauguration: (n: number, the: string, speaker?: string) =>
    `Inauguration: ${n} people gathered as ${lcEn(the)} was opened with garlands and pennants${speaker ? ` – ${speaker} gave a short speech` : ""}.`,
  festWalk: (name?: string) => `goes to the inauguration${name ? ` (${name})` : ""}`,
  festDo: "joins the inauguration celebration",
  hofFields: (farm: string, fields: number, farmers: number) => ` Out beyond the village stands ${farm} with ${fields} freshly broken fields; ${farmers} ${farmers === 1 ? "farmer works" : "farmers work"} there now.`,
  newFields: (n: number) => ` ${n} new ${n === 1 ? "field lies" : "fields lie"} ploughed and ready for sowing.`,
  hofMigrate: (back: number, extra: string) => `The fields between the houses return to meadow (${back} fields); farmsteads rise outside the village in their place.${extra}`,
  buildWalk: (name: string) => `goes to the communal labour (${name})`,
  buildDoDefault: (name: string) => `helps build the project: ${name}`,
  buildDo: {
    felder: "breaks meadows up into fields",
    schotterwege: "spreads gravel on the roads",
    steinwege: "lays paving stones",
    stadtmauer: "builds the town wall",
    tiefschacht: "timbers the new shaft", pumpwerk: "fits pump rods into the shaft", dom: "raises the cathedral wall by another course", hochschule: "builds the lecture hall", kraeutergarten: "digs beds for the herbs", erfinderhaus: "fits the tall window of the workshop", fischteich: "digs out the fish pond", kanal: "digs at the canal", kelterei: "sets up the great press", weinberg: "plants vines on the slope", posthaus: "builds the stable of the post house", museum: "fits glass cases in the museum", musikpavillon: "raises the roof of the bandstand", faerberei: "bricks in the dye vats", glashaus: "sets panes of glass into iron frames", berghuette: "carries beams up the mountain", kaffeehaus: "tiles the counter of the coffee house", akademie: "sets the benches of the lecture hall", wetterwarte: "balances on a ladder with the weather vane", kutschstation: "paves the yard of the coach station", alchemie: "builds a kiln for the alchemist's kitchen", malstube: "puts a big window into the studio", maschinenhaus: "rivets the boiler of the engine house", spritzenhaus: "hoists the bell into the hose tower", taubenhaus: "sets the loft on its post, and the pigeons watch", bahnhof: "lays out the platform", gaswerk: "rivets the gas holder", kassenhaus: "bricks in the strong box of the fund office", telegrafenamt: "carries batteries into the telegraph office", fotoatelier: "fits the glass roof of the studio", imkerei: "nails hives together and hums already", zoo: "sinks fence posts, deeper than planned", kleingarten: "stretches a string for the beds", barbierstube: "screws the big chair to the floor", sendehaus: "bolts another piece onto the mast", garage: "builds a door that is wide enough, twice measured", tischlerei: "sets up a workbench that wobbles, for now", badestelle: "drives posts for the jetty into the river bed", eiskeller: "digs a cellar and walls it up, very thickly", zahnstube: "screws the chair to the floor, for a reason", flugfeld: "raises the hangar and mows a landing strip", konditorei: "carries in an oven, a marble slab and very many moulds", stadtpark: "digs the pond and plants roses round it", sternwarte: "fits the dome onto its rail", kaufhaus: "hangs the lift on its cable, very carefully", signalturm: "carries stones up a great many stairs", kinderstube: "hangs a very small coat hook", irrgarten: "plants a hedge and has to climb over it", springbrunnen: "sets the rim of the basin and tests it by sitting on it", wasserturm: "rivets the big tank and hears nothing for a while", fundbuero: "puts up shelves and loses the pencil", schokofabrik: "sets a copper vat in place and already licks the spoon", seilbahn: "pulls a very long rope up a very steep hill", backofen: "bricks the vault of the village oven and gets clay in both ears", uhrturm: "carries a cogwheel up the tower, step by step", palmenhaus: "sets panes into a very high dome and does not look down", redaktion: "drags a desk into the newspaper office and finds a crossword in the drawer", dampfersteg: "rams posts into the river for the steamer landing", tierarztpraxis: "hangs a very low bell on the vet's door, for the patients", detektei: "carries a desk with a secret drawer into the detective's office", aquaedukt: "lifts a stone into an arch of the aqueduct", botanik: "edges a round bed with stones", teehaus: "raises a red post for the tea house", express: "paints a carriage cherry red", karawanserei: "lays bricks for an arch of the caravanserai", windmuehle: "hoists a sail onto the new windmill", korbmacherei: "digs in a trough for the willow rods", altbauhof: "carries old doors into the salvage yard", vermessung: "carries a drawing table upstairs, exactly level", hangbuehne: "cuts steps of grass into the slope", baggerhalle: "bolts a very large bucket to a very long arm", skihuette: "carries boards uphill, for once without skis", rohrpost: "polishes a brass tube and calls something into it", riesenrad: "bolts spokes together and looks up a lot", kaeserei: "digs the cellar and finds it pleasantly cool", seifensiederei: "bricks in the big kettle", saline: "lays the long pans over the fire pit", papiermuehle: "fits the stampers and the vat", glockengiesserei: "digs the pit for the bells", spielzeug: "builds shelves for ducks", fernsprechamt: "untangles a very long wire", kino: "screws down chairs, row by row", remise: "builds a gate wide enough for a tram", dynamo: "winds copper wire round and round and round", sportplatz: "levels the pitch and argues about where the line goes", hotel: "hangs a chandelier in the hotel, a little to the left", theater: "nails down the boards of the stage", therme: "lines the bath house with stone", muehlteich: "dams up the mill pond", schleuse: "hangs the gates of the lock",
    laternen: "sets up lamp posts",
    wasserleitung: "lays clay pipes",
  } as Record<string, string>,

  // ---- work
  schoolWalk: "hurries to school",
  schoolDo: "learns at school (apprentice)",
  tannerWalk: "goes to work",
  tannerDoElsewhere: "scrapes hides",
  tannerWalkHome: "goes to the tannery",
  apprenticeStory: (name: string, age: number, master: string, masterF: boolean) =>
    `${name} (${age}) lends ${masterF ? "Mistress" : "Master"} ${master} a hand: school in the morning, workshop in the afternoon.`,

  // ---- visitors
  passSnowed: "The pass is snowed in – no traders find their way to the village.",
  arriveWalk: (trader: boolean): string => (trader ? "drives the covered wagon into the village" : "comes up the road with a travelling staff"),
  arriveDo: (trader: boolean): string => (trader ? "sets up a stall at the market" : "looks around the village"),
  visitName: (kind: Kind, lead: string, f: boolean, names: string[]) =>
    kind === "haendler" ? `Caravan of ${lead}` : kind === "gelehrter" ? `Travelling scholar ${lead}` : `${names.length > 1 ? "Travelling journeymen" : f ? "Travelling journeywoman" : "Travelling journeyman"} ${names.join(" and ")}`,
  arriveNews: (p: { kind: Kind; name: string; from: string; wagons: number; names: string[]; stay: number; leadF: boolean; want: string[] }) =>
    p.kind === "haendler" ? `A merchant caravan ${p.from} rolls into the village with ${p.wagons} covered wagons: ${p.names.join(", ")}. They will stay ${p.stay} days at the market and ask above all for ${p.want.length ? p.want.join(", ") : "anything the village can spare"}.`
      : p.kind === "gelehrter" ? `${p.name} comes ${p.from} to the village and means to stay ${p.stay} days. ${p.leadF ? "She" : "He"} knows of things not yet known here.`
      : `${p.name} ${p.names.length > 1 ? "arrive" : "arrives"} ${p.from} on the road and ${p.names.length > 1 ? "seek" : "seeks"} work for a few days.`,
  arriveLog: (name: string, from: string) => `Visit: ${name} (${from})`,
  lectureWalk: "goes to the village square to tell what they know",
  lectureDo: (short?: string): string => (short ? `tells on the square: ${short}` : "tells of faraway cities"),
  lectureStory: (name: string, n: number, text: string, truth: boolean) =>
    `${name} tells ${n} curious listeners on the village square what is known elsewhere: ${text}${truth ? "" : " (Is that so, though?)"}`,

  // ---- trade
  tradeSituation: (p: { from: string; lead: string; good: string; price: string; usual: string; zoll: number; name: string; coins: number }) =>
    `\nSituation: A merchant caravan ${p.from} is at the market. ${p.lead} offers ${p.price} coins apiece for ${p.good} (the usual price is ${p.usual}). ${p.zoll}% of the proceeds go to the common treasury as market toll. ${p.name} has ${p.coins} coins.`,
  tradeQuestion: (name: string, f: boolean, job: string) => `Does ${name} sell some of what ${heEn(f)} produced as ${an(job)} ${job} to the traders?`,
  tradeYes: (good: string) => `sells the ${good} to the traders`,
  tradeNo: "keeps the goods in the village",
  luxuryStory: (name: string, lead: string, item: string, spend: number) => `${name} buys ${item} from ${lead} for ${spend} coins.`,
  councilBuy: (n: number, good: string, cost: number) => `The council buys ${n} ${good} from the caravan for ${cost} coins – the village was short.`,
  cheatCaught: (a: string, lead: string, pct: number) => `${a} catches ${lead} using false weights – the trader meant to pay ${pct}% too little. There is a loud outcry at the market.`,
  smuggleCaught: (a: string, good: string, warden: { name: string; f: boolean } | undefined, fine: number) =>
    `${a} tried to smuggle ${good} past the toll to the traders – ${warden ? `the market bailiff ${warden.name}` : "a neighbour"} noticed. Fine: ${fine} coins, and the good name is gone.`,
  smuggleLog: (name: string, fine: number) => `Smuggling uncovered: ${name} (${fine} coins fine)`,
  smuggleMemory: (good: string) => `Sold ${good} to the traders without paying toll. Nobody noticed.`,
  saleMemory: (n: number, good: string, lead: string, total: number, zoll: number) => `Sold ${n} ${good} to ${lead} for ${total} coins${zoll > 0 ? ` (${Math.round(zoll)} coins toll)` : ""}.`,
  saleStory: (a: string, n: number, good: string, total: number, zoll: number, haggle: number) =>
    `${a} sells ${n} ${good} to the caravan: ${total} coins${haggle > 0 ? " after hard haggling" : haggle < 0 ? ", somewhat under value" : ""}${zoll > 0 ? `, of which ${Math.round(zoll)} coins market toll for the treasury` : ""}.`,
  tradeWalk: (good: string) => `brings ${good} to the market`,
  tradeDo: (lead: string, good: string) => `haggles with ${lead} over ${good}`,
  leaveTrader: (p: { name: string; goods: string[]; taler: number; zoll: number; smuggled: number; caught: number; stayer?: string }) =>
    `${p.name} moves on. ${p.goods.length ? `The people sold ${p.goods.slice(0, 4).join(", ")} – for ${p.taler} coins, of which ${p.zoll} coins market toll went into the treasury` : "There was not much trade this time"}${p.smuggled ? `; goods slipped past the toll ${p.smuggled} ${p.smuggled === 1 ? "time" : "times"}` : ""}${p.caught ? `; fraud or smuggling was uncovered ${p.caught} ${p.caught === 1 ? "time" : "times"}` : ""}.${p.stayer ? ` ${p.stayer}, however, stays in the village.` : ""}`,
  leaveOther: (p: { name: string; ideas: string[]; stayer?: string }) =>
    `${p.name} moves on.${p.ideas.length ? ` Something to talk about stays behind: ${p.ideas.join(", ")}.` : ""}${p.stayer ? ` ${p.stayer}, however, stays and means to settle here.` : ""}`,
  leaveLog: (name: string, goods: string[], taler: number, zoll: number) =>
    `${name}: ${goods.length ? `sold ${goods.slice(0, 5).join(", ")}` : "hardly any trade"} – ${taler} coins, toll ${zoll} coins`,
  stayedLog: (name: string, job: string, from: string) => `Stayed: **${name}** (${job}, ${from})`,

  // ---- town charter
  townDebate: (pop: number) => `The inn gets loud: ${pop} people live here now – more than in many a market town. Should the liege lord be asked for a town charter? The village council is to decide.`,
  charterChron: "A messenger of the liege lord brings the sealed charter: the village has received the **town charter**! It may hold a market, build a wall and elects a mayor. The bells ring all evening.",
  charterLog: "**Town charter** granted",
  electedChron: (p: { again: boolean; name: string; f: boolean; tally: string; loser?: string; hard: boolean }) =>
    `${p.again ? "Re-elected" : "Elected"}: ${p.name} is ${p.f ? mayorEn.f : mayorEn.m} (${p.tally}).${p.loser ? ` ${p.loser} takes the defeat ${p.hard ? "hard" : "calmly"}.` : ""}`,
  electedLog: (again: boolean, f: boolean, name: string, votes: number) => `${again ? "Re-elected" : "Elected"}: ${f ? mayorEn.f : mayorEn.m} **${name}** (${votes} votes)`,
  electedMemory: (again: boolean): string => (again ? "Elected mayor again!" : "I have been elected mayor."),
  electionDispute: " over the mayoral election",
  elderMemory: (name: string) => `In the old days people listened to the old. Now ${name} speaks for everyone.`,
  officeMemory: (title: string) => `I am now the ${title}.`,
  officeStory: (name: string, title: string) => `${name} becomes the town's ${title}.`,
  officeLog: (title: string, name: string) => `New office: ${title} – ${name}`,
  conflictElder: (el: string, m: string) => `${el}, the eldest, accuses ${m} of ruling over the heads of the old. “In the old days the council decided, not one man alone!”`,
  conflictElderWhy: " over the chair of the council",
  conflictGuild: (mayorF: boolean, m: string, zm: string) => `The craftsmen's guild demands from ${mayorF ? mayorEn.f : mayorEn.m} ${m} the right to keep foreign craftsmen away from the market. ${zm} threatens to down tools.`,
  conflictGuildWhy: " over the guild's rights",
  conflictToll: (c: string, vogt: string) => `${c} rails at ${vogt}: the market toll eats up all the profit. Should the toll not be lowered?`,
  conflictTollWhy: " over the market toll",
  conflictWall: (f: string, m: string) => `The farmers grumble: instead of tending the fields they are to toil at the town wall. ${f} says so to ${m}'s face.`,
  conflictWallWhy: " over forced labour on the wall",
  conflictTreasury: (m: string) => `${m} laments the empty town treasury and wants to raise the market toll.`,

  // ---- views, persona, newspaper
  apprenticeLabel: (f: boolean, job: string, master: string | undefined, young: boolean) =>
    `${f ? "Apprentice lass" : "Apprentice lad"}: ${job}${master ? ` under ${master}` : ""}${young ? " (school in the mornings)" : ""}`,
  visitLabel: (name: string, from: string) => `${name} (${from})`,
  personaOffice: (amt: string, isMayor: boolean) => `Holds the office of ${amt}${isMayor ? " – leads the town, is responsible for the treasury, buildings and market" : ""}`,
  personaPassing: (besuch: string) => `Is only passing through: ${besuch}`,
  personaStayed: "Came with a caravan and stayed",
  /** [test, headline] in order; the first test that matches the chronicle text wins */
  headlines: [
    [(t: string) => /\bera\b/.test(t), "A new age begins"],
    [(t: string) => /town charter/i.test(t), "Town charter for our village!"],
    [(t: string) => /\bmayor\b/i.test(t) && /Elected|Re-elected/.test(t), "The town has voted"],
    [(t: string) => /[Cc]aravan/.test(t), "Merchants at the market"],
    [(t: string) => /[Tt]ravelling scholar|tells .* what is known elsewhere/.test(t), "Knowledge from afar"],
    [(t: string) => /New knowledge opens/.test(t), "New knowledge, new paths"],
    [(t: string) => /communal labour|Finished: /.test(t), "Built together"],
    [(t: string) => /[Ss]muggl|past the toll/.test(t), "Smuggling at the market"],
  ] as [(t: string) => boolean, string][],
  reportEra: (era: string, laws: number, total: number, next?: string) => `Era: ${era}; ${laws} of ${total} natural laws discovered${next ? `; next: ${next}` : ""}`,
  reportBuilding: (list: { name: string; pct: number; missing: string[] }[]) =>
    `Communal labour in progress: ${list.map((p) => `${p.name} ${p.pct}%${p.missing.length ? ` (missing: ${p.missing.join(", ")})` : ""}`).join("; ")}`,
  reportTrade: (verkauf: number, zoll: number, pct: number) => `Trade with foreign merchants: ${verkauf} coins earned by the villagers, **${zoll} coins market toll** (${pct}%) for the treasury`,
  reportApprentices: (n: number, school: number) => `Apprentices under 17: ${n} (${school} of them still go to school in the mornings)`,
  reportTown: (day: number, year: number, mayor: string, offices: string) => `Town since day ${day} of year ${year}; Mayor: ${mayor}; Offices: ${offices}`,
};

const de: typeof en = {
  goods: {
    korn: "Korn", gemuese: "Rüben und Kohl", brot: "Brot", mehl: "Mehl", tuch: "Tuch", wolle: "Wolle", werkzeug: "Werkzeug", naegel: "Nägel", spiesse: "Spieße",
    glas: "Glas", ziegel: "Ziegel", kalk: "Kalk", leder: "Leder", keramik: "Töpferwaren", honig: "Honig", bier: "Bier", mus: "Eingemachtes", obst: "Obst", fleisch: "Fleisch", bretter: "Bretter", holzkohle: "Holzkohle", holz: "Holz", kaese: "Käse", eisen: "Eisen", stein: "Stein",
  },
  goodsOne: {},
  origins: ["aus dem Süden", "vom Salzweg", "aus der Stadt am Strom", "über den Pass im Osten", "aus dem Weinland", "von der Küste", "aus dem Bergland", "vom Bischofssitz"],
  hofNames: ["Neuhof", "Wiesenhof", "Lindenhof", "Sonnenhof", "Birkenhof", "Bachhof", "Eichhof", "Rodehof"],
  luxuries: ["ein Stück Tuch aus Flandern", "Pfeffer und Nelken", "einen Kupferkessel", "bunte Bänder", "ein Messer aus Stahl", "Glasperlen", "einen Beutel Salz"],
  tannerWork: ["legt Häute in die Lohgrube", "schabt Häute am Gerberbaum", "walkt Leder"],
  he: heDe,
  femaleJob: (m) => (m.endsWith("er") ? m + "in" : m),
  lcThe: lcDe,
  datThe: datDe,
  mayor: mayorDe,
  elder: { m: "Ältester", f: "Älteste" },
  offices: {
    schreiber: { m: "Stadtschreiber", f: "Stadtschreiberin" },
    marktvogt: { m: "Marktvogt", f: "Marktvögtin" },
    buettel: { m: "Büttel", f: "Büttelin" },
  },
  envoy: "Gesandter des Lehnsherrn",
  nothing: "–",

  eraDawns: (name, desc) => `Ein neues Zeitalter bricht an: die ${name}. ${desc} Die Alten schütteln den Kopf, die Jungen können es kaum erwarten.`,
  eraLog: (name) => `Neues Zeitalter: **${name}**`,
  discoveryNews: (unlock, projs, next) =>
    `Neues Wissen eröffnet neue Wege: ${unlock}.${projs.length ? ` Der Dorfrat kann nun über ${projs.join(" und ")} beraten.` : ""}${next.length ? ` Die Klügsten ahnen schon Weiteres (${next.slice(0, 2).join(", ")}).` : ""}`,
  needPop: (n) => `${n} Einwohner`,
  needTown: "das Stadtrecht",
  needYear: (n) => `das ${n}. Jahr`, needLine: "eine fertige Bahnstrecke", needTeam: "sieben junge Leute, die rennen können", needSight: "ein Theater oder ein Museum", needCircus: "ein Besuch des Zirkus", needCows: "zwei Kühe", needBrine: "eine Salzquelle", needPhotographer: "jemand mit Fotoapparat", needRoad: "eine längere Straße", needGravel: "eine Schotterstraße", needWinter: "ein erster Winter im Dorf", needDoctor: "eine ärztliche Praxis im Dorf",
  needTowns: "eine bekannte Nachbarstadt", needCrew: "eine freiwillige Feuerwehr", needGoal: "ein Bergwerk oder ein Weiler als Ziel für die Bahn", needFarBank: "ein lohnendes Ziel am anderen Ufer", needInland: "ein Dorf im Binnenland (am Meer gibt es den Leuchtturm)", needSea: "ein Dorf am Meer", needGreat: "das Ende des laufenden Großbaus", needPieces: "vier Dinge, die das Zeigen lohnen (Funde, Erfindungen, Kränze, Erbstücke)", needHermit: "jemand, der schon auf dem Berg lebt", needBand: "eine Kapelle, die dort spielt", needSpring: "eine warme Quelle, die beim Erkunden gefunden wurde", needRiver: "einen Fluss nahe genug an den Feldern", needSeeds: "Samen von Obstbäumen, aus der Wildnis oder von fahrenden Händlern", needPit: "eine offene Erzgrube", needOrder: "ein Orden, der um Land bittet",
  discoveryLog: (short, unlock) => `Entdeckt: **${short}** – ${unlock}`,
  godDiscovery: (name, text) => `${name} hat entdeckt: ${text}`,

  projectMotion: (p) => ({
    title: `Soll das Dorf ${p.what} (${p.taler} Taler aus der Kasse${p.mat ? `, dazu ${p.mat}` : ""})?`,
    yes: `Es wird gebaut: ${p.name}`,
    no: `Kein Geld für ${p.name}`,
    lage: `In der Gemeinschaftskasse liegen ${p.treasury} Taler. Nutzen: ${p.benefit}.${p.by ? ` Den Antrag stellt ${p.by}.` : ""}`,
  }),
  zollMotion: (p) => ({
    title: `Soll der Marktzoll auf Verkäufe an fremde Händler von ${p.from} % auf ${p.to} % ${p.up ? "steigen" : "sinken"}?`,
    yes: `Der Marktzoll beträgt jetzt ${p.to} %`,
    no: `Der Marktzoll bleibt bei ${p.from} %`,
    lage: `Im letzten Jahr brachte der Zoll ${p.lastYear} Taler. In der Kasse liegen ${p.treasury} Taler.`,
  }),
  stadtMotion: (p) => ({
    title: `Soll das Dorf beim Landesherrn das Stadtrecht erbitten (${p.fee} Taler Gebühr)?`,
    yes: "Das Dorf wird eine Stadt – mit Bürgermeister, Markt und Mauer",
    no: "Man bleibt ein Dorf",
    lage: `Das Dorf zählt ${p.pop} Einwohner und lebt in der ${p.era}. Eine Stadt hat Marktrecht, einen gewählten Bürgermeister und darf eine Mauer bauen – aber auch neue Ämter und Streit.`,
  }),
  stadtRejected: "Die Alten sind erleichtert.",
  stadtGranted: "Die Urkunde wird beim Landesherrn erbeten.",

  projectRejectedLog: (name) => `Abgelehnt: ${name}`,
  projectNoFunds: "Doch die Kasse reicht inzwischen nicht mehr – der Bau muss warten.",
  projectDecidedLog: (name, taler) => `Beschlossen: **${name}** (${taler} Taler)`,
  projectStartLog: (name) => `Baubeginn: ${name}`,
  projectStarted: (missing) => `Die Arbeit beginnt; Gemeinwerk gegen Lohn aus der Kasse.${missing ? " Ein Teil des Materials fehlt noch." : ""}`,
  boughtMaterial: (the, cost) => `Für ${lcDe(the)} kauft der Rat fehlendes Material von auswärts (${cost} Taler).`,
  communalWork: (a, b, the, pct) => `${a} und ${b} arbeiten im Gemeinwerk an ${datDe(the)} (${pct} %).`,
  projectFinished: (the, isFields, benefit, extra) => `Geschafft: ${the} ${isFields ? "ist angelegt" : "ist fertig"} – ${benefit}.${extra}`,
  finishLog: (name, benefit) => `Fertig: **${name}** – ${benefit}`,
  needTanner: " Jetzt braucht das Dorf einen Gerber.",
  inauguration: (n, the, speaker) =>
    `Einweihung: ${n} Leute versammelten sich, als ${lcDe(the)} mit Girlanden und Wimpeln eingeweiht wurde${speaker ? ` – ${speaker} hielt eine kleine Rede` : ""}.`,
  festWalk: (name) => `geht zur Einweihung${name ? ` (${name})` : ""}`,
  festDo: "feiert die Einweihung mit",
  hofFields: (farm, fields, farmers) => ` Draußen vor dem Dorf steht der ${farm} mit ${fields} frisch umgebrochenen Feldern; ${farmers} Bauern arbeiten nun dort.`,
  newFields: (n) => ` ${n} neue Felder liegen umgebrochen bereit für die Saat.`,
  hofMigrate: (back, extra) => `Die Äcker zwischen den Häusern werden wieder zu Wiesen (${back} Felder); dafür entstehen Höfe draußen vor dem Dorf.${extra}`,
  buildWalk: (name) => `geht zum Gemeinwerk (${name})`,
  buildDoDefault: (name) => `baut mit am Projekt: ${name}`,
  buildDo: {
    felder: "bricht Wiesen zu Äckern um",
    schotterwege: "streut Schotter auf die Wege",
    steinwege: "setzt Pflastersteine",
    stadtmauer: "mauert an der Stadtmauer",
    tiefschacht: "zimmert den neuen Schacht aus", pumpwerk: "baut das Pumpengestänge in den Schacht", dom: "mauert am Dom weiter", hochschule: "baut am Hörsaal", kraeutergarten: "legt Kräuterbeete an", erfinderhaus: "setzt das hohe Fenster der Werkstatt ein", fischteich: "gräbt den Fischteich aus", kanal: "gräbt am Kanal", kelterei: "stellt die große Presse auf", weinberg: "pflanzt Reben am Hang", posthaus: "baut den Stall des Posthauses", museum: "setzt Vitrinen im Museum ein", musikpavillon: "setzt das Dach auf den Musikpavillon", faerberei: "mauert die Färberbottiche ein", glashaus: "setzt Glasscheiben in Eisenrahmen", berghuette: "trägt Balken den Berg hinauf", kaffeehaus: "fliest die Theke im Kaffeehaus", akademie: "stellt die Bänke im Hörsaal auf", wetterwarte: "balanciert mit der Wetterfahne auf der Leiter", kutschstation: "pflastert den Hof der Kutschstation", alchemie: "mauert den Ofen der Alchemistenküche", malstube: "setzt das große Fenster in die Malstube ein", maschinenhaus: "nietet den Kessel im Maschinenhaus", spritzenhaus: "zieht die Glocke in den Schlauchturm", taubenhaus: "setzt den Schlag auf den Pfosten, und die Tauben schauen zu", bahnhof: "legt den Bahnsteig an", gaswerk: "nietet den Gasbehälter", kassenhaus: "mauert den Tresor im Kassenhaus ein", telegrafenamt: "trägt Batterien ins Telegrafenamt", fotoatelier: "setzt das Glasdach des Ateliers ein", imkerei: "nagelt Bienenstöcke zusammen und summt schon", zoo: "setzt Zaunpfähle, tiefer als geplant", kleingarten: "spannt eine Schnur für die Beete", barbierstube: "schraubt den großen Stuhl fest", sendehaus: "setzt noch ein Stück auf den Mast", garage: "baut ein Tor, breit genug, zweimal gemessen", tischlerei: "stellt eine Hobelbank auf, die vorerst wackelt", badestelle: "rammt Pfosten für den Steg in den Flussgrund", eiskeller: "gräbt einen Keller und mauert ihn sehr dick aus", zahnstube: "schraubt den Stuhl am Boden fest, aus Gründen", flugfeld: "richtet den Schuppen auf und mäht eine Landebahn", konditorei: "trägt einen Ofen, eine Marmorplatte und sehr viele Formen hinein", stadtpark: "gräbt den Teich und pflanzt Rosen darum", sternwarte: "setzt die Kuppel auf ihre Schiene", kaufhaus: "hängt den Lift ans Seil, sehr vorsichtig", signalturm: "trägt Steine sehr viele Stufen hinauf", kinderstube: "schraubt einen sehr kleinen Kleiderhaken an", irrgarten: "pflanzt eine Hecke und muss darübersteigen", springbrunnen: "setzt den Beckenrand und prüft ihn durch Hinsetzen", wasserturm: "nietet den großen Kessel und hört eine Weile nichts", fundbuero: "baut Regale auf und verliert dabei den Bleistift", schokofabrik: "setzt einen Kupferkessel ein und leckt schon den Löffel ab", seilbahn: "zieht ein sehr langes Seil einen sehr steilen Hügel hinauf", backofen: "mauert das Gewölbe vom Backhaus und hat Lehm in beiden Ohren", uhrturm: "trägt ein Zahnrad den Turm hinauf, Stufe für Stufe", palmenhaus: "setzt Scheiben in eine sehr hohe Kuppel und schaut nicht hinunter", redaktion: "schleppt einen Schreibtisch in die Redaktion und findet in der Schublade ein Kreuzworträtsel", dampfersteg: "rammt Pfähle für den Dampfersteg in den Fluss", tierarztpraxis: "hängt an die Tür der Tierarztpraxis eine sehr niedrige Glocke, für die Patienten", detektei: "trägt einen Schreibtisch mit Geheimfach in die Detektei", aquaedukt: "setzt einen Stein in einen Bogen des Aquädukts", botanik: "fasst ein rundes Beet mit Steinen ein", teehaus: "stellt einen roten Pfosten für das Teehaus auf", express: "streicht einen Wagen kirschrot", karawanserei: "mauert an einem Bogen der Karawanserei", windmuehle: "zieht einen Flügel an der neuen Windmühle hoch", korbmacherei: "gräbt einen Trog für die Weidenruten ein", altbauhof: "trägt alte Türen in den Altbauhof", vermessung: "trägt einen Zeichentisch die Treppe hinauf, genau waagerecht", hangbuehne: "schneidet Grasstufen in den Hang", baggerhalle: "schraubt eine sehr große Schaufel an einen sehr langen Arm", skihuette: "trägt Bretter den Hang hinauf, ausnahmsweise ohne Skier", rohrpost: "poliert ein Messingrohr und ruft etwas hinein", riesenrad: "schraubt Speichen zusammen und schaut oft nach oben", kaeserei: "gräbt den Keller und findet ihn angenehm kühl", seifensiederei: "mauert den großen Kessel ein", saline: "legt die langen Pfannen über die Feuergrube", papiermuehle: "setzt Stampfwerk und Bütte ein", glockengiesserei: "gräbt die Grube für die Glocken", spielzeug: "baut Regale für Enten", fernsprechamt: "entwirrt einen sehr langen Draht", kino: "schraubt Stühle fest, Reihe für Reihe", remise: "baut ein Tor, breit genug für eine Bahn", dynamo: "wickelt Kupferdraht, Runde um Runde um Runde", sportplatz: "ebnet den Sportplatz und streitet, wo die Linie verläuft", hotel: "hängt im Hotel einen Kronleuchter auf, etwas weiter links", theater: "nagelt die Bretter fest, die die Welt bedeuten", therme: "mauert die Becken der Therme", muehlteich: "staut den Mühlteich auf", schleuse: "hängt die Schleusentore ein",
    laternen: "stellt Laternenpfähle auf",
    wasserleitung: "verlegt Tonröhren",
  },

  schoolWalk: "läuft zur Schule",
  schoolDo: "lernt in der Schule (Lehrling)",
  tannerWalk: "geht zur Arbeit",
  tannerDoElsewhere: "schabt Häute",
  tannerWalkHome: "geht zur Gerberei",
  apprenticeStory: (name, age, master, masterF) =>
    `${name} (${age}) geht ${masterF ? "Meisterin" : "Meister"} ${master} zur Hand: vormittags Schule, nachmittags Werkstatt.`,

  passSnowed: "Der Pass ist verschneit – keine Händler finden den Weg ins Dorf.",
  arriveWalk: (trader) => (trader ? "lenkt den Planwagen ins Dorf" : "kommt mit dem Wanderstab die Straße herauf"),
  arriveDo: (trader) => (trader ? "baut am Markt einen Stand auf" : "sieht sich im Dorf um"),
  visitName: (kind, lead, f, names) =>
    kind === "haendler" ? `Karawane von ${lead}` : kind === "gelehrter" ? `${f ? "Wandergelehrte" : "Wandergelehrter"} ${lead}` : `${names.length > 1 ? "Wandergesellen" : f ? "Wandergesellin" : "Wandergeselle"} ${names.join(" und ")}`,
  arriveNews: (p) =>
    p.kind === "haendler" ? `Eine Händlerkarawane ${p.from} rollt mit ${p.wagons} Planwagen ins Dorf: ${p.names.join(", ")}. Sie bleiben ${p.stay} Tage am Markt und fragen besonders nach ${p.want.length ? p.want.join(", ") : "allem, was das Dorf übrig hat"}.`
      : p.kind === "gelehrter" ? `${p.name} kommt ${p.from} ins Dorf und will ${p.stay} Tage bleiben. ${p.leadF ? "Sie" : "Er"} weiß von Dingen, die man hier noch nicht kennt.`
      : `${p.name} ${p.names.length > 1 ? "kommen" : "kommt"} ${p.from} auf der Walz ins Dorf und ${p.names.length > 1 ? "suchen" : "sucht"} für ein paar Tage Arbeit.`,
  arriveLog: (name, from) => `Besuch: ${name} (${from})`,
  lectureWalk: "geht zum Dorfplatz, um zu erzählen",
  lectureDo: (short) => (short ? `erzählt auf dem Platz: ${short}` : "erzählt von fernen Städten"),
  lectureStory: (name, n, text, truth) =>
    `${name} erzählt ${n} Neugierigen auf dem Dorfplatz, was man anderswo weiß: ${text}${truth ? "" : " (Ob das stimmt?)"}`,

  tradeSituation: (p) =>
    `\nLage: Eine Händlerkarawane ${p.from} steht am Markt. ${p.lead} bietet für ${p.good} ${p.price} Taler je Stück (üblich sind ${p.usual}). Vom Erlös gehen ${p.zoll} % Marktzoll an die Gemeinschaftskasse. ${p.name} hat ${p.coins} Taler.`,
  tradeQuestion: (name, f, job) => `Verkauft ${name} einen Teil von dem, was ${heDe(f)} als ${job} erzeugt hat, an die Händler?`,
  tradeYes: (good) => `verkauft ${good} an die Händler`,
  tradeNo: "behält die Ware im Dorf",
  luxuryStory: (name, lead, item, spend) => `${name} kauft bei ${lead} ${item} für ${spend} Taler.`,
  councilBuy: (n, good, cost) => `Der Rat kauft bei der Karawane ${n} ${good} für ${cost} Taler – im Dorf war es knapp.`,
  cheatCaught: (a, lead, pct) => `${a} ertappt ${lead} mit falschen Gewichten – der Händler wollte ${pct} % zu wenig zahlen. Es gibt lautes Gezeter am Markt.`,
  smuggleCaught: (a, good, warden, fine) =>
    `${a} wollte ${good} am Zoll vorbei an die Händler schaffen – ${warden ? `${warden.f ? "die Marktvögtin" : "der Marktvogt"} ${warden.name}` : "ein Nachbar"} hat es bemerkt. Strafe: ${fine} Taler, und der Ruf ist hin.`,
  smuggleLog: (name, fine) => `Schmuggel aufgeflogen: ${name} (${fine} Taler Strafe)`,
  smuggleMemory: (good) => `Habe ${good} ohne Zoll an die Händler verkauft. Hat keiner gemerkt.`,
  saleMemory: (n, good, lead, total, zoll) => `Habe ${n} ${good} an ${lead} verkauft, für ${total} Taler${zoll > 0 ? ` (${Math.round(zoll)} Taler Zoll)` : ""}.`,
  saleStory: (a, n, good, total, zoll, haggle) =>
    `${a} verkauft ${n} ${good} an die Karawane: ${haggle > 0 ? "nach zähem Feilschen " : haggle < 0 ? "etwas unter Wert " : ""}${total} Taler${zoll > 0 ? `, davon ${Math.round(zoll)} Taler Marktzoll für die Kasse` : ""}.`,
  tradeWalk: (good) => `bringt ${good} zum Markt`,
  tradeDo: (lead, good) => `feilscht mit ${lead} um ${good}`,
  leaveTrader: (p) =>
    `${p.name} zieht weiter. ${p.goods.length ? `Die Leute haben ${p.goods.slice(0, 4).join(", ")} verkauft – für ${p.taler} Taler, davon ${p.zoll} Taler Marktzoll in die Kasse` : "Viel Handel gab es diesmal nicht"}${p.smuggled ? `; ${p.smuggled}× ging Ware am Zoll vorbei` : ""}${p.caught ? `; ${p.caught}× flog Betrug oder Schmuggel auf` : ""}.${p.stayer ? ` ${p.stayer} aber bleibt im Dorf.` : ""}`,
  leaveOther: (p) =>
    `${p.name} zieht weiter.${p.ideas.length ? ` Zurück bleibt Gesprächsstoff: ${p.ideas.join(", ")}.` : ""}${p.stayer ? ` ${p.stayer} aber bleibt und will sich hier niederlassen.` : ""}`,
  leaveLog: (name, goods, taler, zoll) =>
    `${name}: ${goods.length ? `verkauft ${goods.slice(0, 5).join(", ")}` : "kaum Handel"} – ${taler} Taler, Zoll ${zoll} Taler`,
  stayedLog: (name, job, from) => `Geblieben: **${name}** (${job}, ${from})`,

  townDebate: (pop) => `Im Gasthaus wird es laut: ${pop} Menschen leben jetzt hier – mehr als in manchem Marktflecken. Soll man beim Landesherrn das Stadtrecht erbitten? Der Dorfrat soll entscheiden.`,
  charterChron: "Ein Bote des Landesherrn bringt die gesiegelte Urkunde: Das Dorf hat das **Stadtrecht**! Es darf einen Markt halten, eine Mauer bauen und wählt einen Bürgermeister. Die Glocken läuten den ganzen Abend.",
  charterLog: "**Stadtrecht** verliehen",
  electedChron: (p) =>
    `${p.again ? "Wiedergewählt" : "Gewählt"}: ${p.name} ist ${p.f ? mayorDe.f : mayorDe.m} (${p.tally}).${p.loser ? ` ${p.loser} nimmt die Niederlage ${p.hard ? "schwer" : "gelassen"}.` : ""}`,
  electedLog: (again, f, name, votes) => `${again ? "Wiedergewählt" : "Gewählt"}: ${f ? mayorDe.f : mayorDe.m} **${name}** (${votes} Stimmen)`,
  electedMemory: (again) => (again ? "Wieder zum Bürgermeister gewählt!" : "Ich bin zum Bürgermeister gewählt worden."),
  electionDispute: " wegen der Bürgermeisterwahl",
  elderMemory: (name) => `Früher hat man auf die Alten gehört. Jetzt redet ${name} für alle.`,
  officeMemory: (title) => `Ich bin jetzt ${title} der Stadt.`,
  officeStory: (name, title) => `${name} wird ${title} der Stadt.`,
  officeLog: (title, name) => `Neues Amt: ${title} – ${name}`,
  conflictElder: (el, m) => `${el}, der Älteste, wirft ${m} vor, über die Köpfe der Alten hinweg zu regieren. „Früher hat der Rat entschieden, nicht ein Einzelner!“`,
  conflictElderWhy: " um den Vorsitz im Rat",
  conflictGuild: (mayorF, m, zm) => `Die Handwerksgilde verlangt vom ${mayorF ? "der Bürgermeisterin" : "Bürgermeister"} ${m} das Recht, fremde Handwerker vom Markt fernzuhalten. ${zm} droht mit Arbeitsniederlegung.`,
  conflictGuildWhy: " um die Zunftrechte",
  conflictToll: (c, vogt) => `${c} schimpft auf ${vogt}: Der Marktzoll fresse den ganzen Gewinn. Ob man den Zoll nicht senken solle?`,
  conflictTollWhy: " wegen des Marktzolls",
  conflictWall: (f, m) => `Die Bauern murren: Statt auf den Äckern sollen sie an der Stadtmauer schuften. ${f} sagt es ${m} ins Gesicht.`,
  conflictWallWhy: " wegen der Mauerfron",
  conflictTreasury: (m) => `${m} klagt über die leere Stadtkasse und will den Marktzoll erhöhen.`,

  apprenticeLabel: (f, job, master, young) =>
    `${f ? "Lehrmädchen" : "Lehrbub"}: ${job}${master ? ` bei ${master}` : ""}${young ? " (vormittags Schule)" : ""}`,
  visitLabel: (name, from) => `${name} (${from})`,
  personaOffice: (amt, isMayor) => `Hat das Amt: ${amt}${isMayor ? " – führt die Stadt, verantwortet Kasse, Bauten und Markt" : ""}`,
  personaPassing: (besuch) => `Ist nur auf der Durchreise: ${besuch}`,
  personaStayed: "Ist mit einer Karawane gekommen und geblieben",
  headlines: [
    [(t) => /Zeitalter/.test(t), "Eine neue Zeit bricht an"],
    [(t) => /Stadtrecht/.test(t), "Stadtrecht für unser Dorf!"],
    [(t) => /Bürgermeister/.test(t) && /Gewählt|Wiedergewählt/.test(t), "Die Stadt hat gewählt"],
    [(t) => /Karawane/.test(t), "Händler am Markt"],
    [(t) => /Wandergelehrte|erzählt .* was man anderswo weiß/.test(t), "Wissen aus der Fremde"],
    [(t) => /Neues Wissen eröffnet/.test(t), "Neues Wissen, neue Wege"],
    [(t) => /Gemeinwerk|Geschafft: /.test(t), "Gemeinsam gebaut"],
    [(t) => /Schmuggel|am Zoll vorbei/.test(t), "Schmuggel am Markt"],
  ],
  reportEra: (era, laws, total, next) => `Zeitalter: ${era}; ${laws} von ${total} Naturgesetzen entdeckt${next ? `; nächstes: ${next}` : ""}`,
  reportBuilding: (list) =>
    `Gemeinwerk im Bau: ${list.map((p) => `${p.name} ${p.pct} %${p.missing.length ? ` (es fehlt: ${p.missing.join(", ")})` : ""}`).join("; ")}`,
  reportTrade: (verkauf, zoll, pct) => `Handel mit fremden Händlern: ${verkauf} Taler Erlös für die Bewohner, **${zoll} Taler Marktzoll** (${pct} %) für die Kasse`,
  reportApprentices: (n, school) => `Lehrlinge unter 17: ${n} (${school} davon gehen vormittags noch zur Schule)`,
  reportTown: (day, year, mayor, offices) => `Stadt seit Tag ${day} im Jahr ${year}; Bürgermeister: ${mayor}; Ämter: ${offices}`,
};

const plN = (n: number, one: string, few: string, many: string) => (n === 1 ? one : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? few : many);
const talar = (n: number) => plN(n, "talar", "talary", "talarów");
const dni = (n: number) => plN(n, "dzień", "dni", "dni");

const pl: typeof en = {
  goods: {
    korn: "zboże", gemuese: "warzywa", brot: "chleb", mehl: "mąka", tuch: "sukno", wolle: "wełna", werkzeug: "narzędzia", naegel: "gwoździe", spiesse: "włócznie",
    glas: "szkło", ziegel: "cegły", kalk: "wapno", leder: "skóry", keramik: "wyroby garncarskie", honig: "miód", bier: "piwo", mus: "przetwory", obst: "owoce", fleisch: "mięso", bretter: "deski", holzkohle: "węgiel drzewny", holz: "drewno", kaese: "ser", eisen: "żelazo", stein: "kamień",
  },
  goodsOne: {},
  origins: ["z południa", "ze szlaku solnego", "z miasta nad rzeką", "przez przełęcz na wschodzie", "z krainy winnic", "znad morza", "z górskiej krainy", "z siedziby biskupa"],
  hofNames: ["Nowy Folwark", "Łąkowy Folwark", "Lipowy Folwark", "Słoneczny Folwark", "Brzozowy Folwark", "Potokowy Folwark", "Dębowy Folwark", "Polanowy Folwark"],
  luxuries: ["kawałek flandryjskiego sukna", "pieprz i goździki", "miedziany czajnik", "kolorowe wstążki", "stalowy nóż", "szklane koraliki", "woreczek soli"],
  tannerWork: ["kładzie skóry do dołu garbarskiego", "skrobie skóry na garbarskim drążku", "fulluje skórę"],
  he: (f: boolean): string => (f ? "ona" : "on"),
  femaleJob: (m) => (m.endsWith("nik") ? m.slice(0, -3) + "niczka" : m.endsWith("arz") ? m.slice(0, -3) + "arka" : m),
  lcThe: (t) => t,
  datThe: (t) => t,
  mayor: { m: "burmistrz", f: "burmistrzyni" },
  elder: { m: "Starszy", f: "Starsza" },
  offices: {
    schreiber: { m: "Pisarz miejski", f: "Pisarka miejska" },
    marktvogt: { m: "Wójt targowy", f: "Wójtowa targowa" },
    buettel: { m: "Woźny", f: "Woźna" },
  },
  envoy: "Wysłannik pana",
  nothing: "–",

  eraDawns: (name, desc) => `Nowa epoka nadchodzi: ${name}. ${desc} Starzy kiwają głowami, młodzi nie mogą się doczekać.`,
  eraLog: (name) => `Nowa epoka: **${name}**`,
  discoveryNews: (unlock, projs, next) =>
    `Nowa wiedza otwiera nowe drogi: ${unlock}.${projs.length ? ` Rada wiejska może teraz naradzać się o: ${projs.join(" i ")}.` : ""}${next.length ? ` Najbystrzejsi już przeczuwają więcej (${next.slice(0, 2).join(", ")}).` : ""}`,
  needPop: (n) => `${n} mieszkańców`,
  needTown: "prawa miejskie",
  needYear: (n) => `rok ${n}`, needLine: "otwarta linia kolejowa", needTeam: "siedem młodych osób, które umieją biegać", needSight: "teatr albo muzeum", needCircus: "wizyta cyrku", needCows: "dwie krowy", needBrine: "solne źródło", needPhotographer: "ktoś z aparatem", needRoad: "dłuższa droga", needGravel: "droga żwirowa", needWinter: "pierwsza zima we wsi", needDoctor: "lekarz we wsi",
  needTowns: "znane sąsiednie miasto", needCrew: "ochotnicza straż ogniowa", needGoal: "kopalnia albo osada jako cel dla kolei", needFarBank: "cel wart drogi na drugim brzegu", needInland: "wieś w głębi lądu (nad morzem jest latarnia)", needSea: "wieś nad morzem", needGreat: "koniec trwającej wielkiej budowy", needPieces: "cztery rzeczy warte pokazania (znaleziska, wynalazki, wieńce, pamiątki)", needHermit: "ktoś, kto już mieszka na górze", needBand: "kapela, która by tam grała", needSpring: "ciepłe źródło odkryte przez zwiadowców", needRiver: "rzeka dość blisko pól", needSeeds: "nasiona drzew owocowych, z dziczy albo od wędrownych kupców", needPit: "otwarta kopalnia rudy", needOrder: "zakon, który prosi o ziemię",
  discoveryLog: (short, unlock) => `Odkryto: **${short}** – ${unlock}`,
  godDiscovery: (name, text) => `${name} odkrywa: ${text}`,

  projectMotion: (p) => ({
    title: `Czy wieś ma ${p.what} (${p.taler} ${talar(p.taler)} ze skarbca${p.mat ? `, plus ${p.mat}` : ""})?`,
    yes: `Budowa się zacznie: ${p.name}`,
    no: `Brak pieniędzy – ${p.name} musi poczekać`,
    lage: `W skarbcu wspólnoty jest ${p.treasury} ${talar(p.treasury)}. Pożytek: ${p.benefit}.${p.by ? ` Wniosek składa ${p.by}.` : ""}`,
  }),
  zollMotion: (p) => ({
    title: `Czy cło targowe od sprzedaży obcym kupcom ma ${p.up ? "wzrosnąć" : "spaść"} z ${p.from}% do ${p.to}%?`,
    yes: `Cło targowe wynosi teraz ${p.to}%`,
    no: `Cło targowe pozostaje na ${p.from}%`,
    lage: `W zeszłym roku cło przyniosło ${p.lastYear} ${talar(p.lastYear)}. W skarbcu jest ${p.treasury} ${talar(p.treasury)}.`,
  }),
  stadtMotion: (p) => ({
    title: `Czy wieś ma prosić pana o prawa miejskie (opłata ${p.fee} ${talar(p.fee)})?`,
    yes: "Wieś zostanie miastem – z burmistrzem, targiem i murem",
    no: "Pozostaje wsią",
    lage: `Wieś liczy ${p.pop} mieszkańców i żyje w ${p.era}. Miasto ma prawo targu, wybieranego burmistrza i może zbudować mur – ale też nowe urzędy i kłótnie.`,
  }),
  stadtRejected: "Starsi odetchnęli z ulgą.",
  stadtGranted: "Prośba o dokument idzie do pana.",

  projectRejectedLog: (name) => `Odrzucono: ${name}`,
  projectNoFunds: "Ale w skarbcu zabrakło pieniędzy – budowa musi poczekać.",
  projectDecidedLog: (name, taler) => `Postanowiono: **${name}** (${taler} ${talar(taler)})`,
  projectStartLog: (name) => `Rozpoczęcie budowy: ${name}`,
  projectStarted: (missing) => `Praca się zaczyna; wspólne roboty za zapłatę ze skarbca.${missing ? " Część materiałów wciąż brakuje." : ""}`,
  boughtMaterial: (the, cost) => `Dla ${the} rada kupuje brakujący materiał z zewnątrz (${cost} ${talar(cost)}).`,
  communalWork: (a, b, the, pct) => `${a} i ${b} pracują przy: ${the}, w ramach wspólnych robót (${pct}%).`,
  projectFinished: (the, isFields, benefit, extra) => `Ukończono: ${the}${isFields ? ", pola wytyczone" : ""} – ${benefit}.${extra}`,
  finishLog: (name, benefit) => `Ukończono: **${name}** – ${benefit}`,
  needTanner: " Teraz wieś potrzebuje garbarza.",
  inauguration: (n, the, speaker) =>
    `Poświęcenie: ${n} ${plN(n, "osoba", "osoby", "osób")} zebrało się, gdy ${the} otwarto z girlandami i chorągiewkami${speaker ? ` – ${speaker} wygłosił krótką mowę` : ""}.`,
  festWalk: (name) => `idzie na uroczystość otwarcia${name ? ` (${name})` : ""}`,
  festDo: "bierze udział w uroczystości otwarcia",
  hofFields: (farm, fields, farmers) => ` Za wsią stoi ${farm} z ${fields} świeżo zaoranymi polami; pracuje tam ${farmers} ${plN(farmers, "rolnik", "rolnicy", "rolników")}.`,
  newFields: (n) => ` ${n} ${plN(n, "nowe pole", "nowe pola", "nowych pól")} – zaorane i gotowe do siewu.`,
  hofMigrate: (back, extra) => `Pola między domami wracają do łąk (${back} ${plN(back, "pole", "pola", "pól")}); w ich miejsce powstają folwarki za wsią.${extra}`,
  buildWalk: (name) => `idzie na wspólne roboty (${name})`,
  buildDoDefault: (name) => `pomaga budować: ${name}`,
  buildDo: {
    felder: "zamienia łąki w pola",
    schotterwege: "sypie żwir na drogi",
    steinwege: "układa kamienne chodniki",
    stadtmauer: "buduje mur miejski",
    tiefschacht: "stempluje nowy szyb", pumpwerk: "montuje pompy w szybie", dom: "muruje katedrę", hochschule: "buduje salę wykładową", kraeutergarten: "zakłada grządki na zioła", erfinderhaus: "osadza wysokie okno warsztatu", fischteich: "kopie staw rybny", kanal: "kopie kanał", kelterei: "ustawia wielką prasę", weinberg: "sadzi winorośl na zboczu", posthaus: "buduje stajnię domu pocztowego", museum: "wstawia gabloty w muzeum", musikpavillon: "stawia dach altany muzycznej", faerberei: "obmurowuje kadzie farbiarskie", glashaus: "wstawia szyby w żelazne ramy", berghuette: "wnosi belki na górę", kaffeehaus: "układa kafle na ladzie kawiarni", akademie: "ustawia ławy w sali wykładowej", wetterwarte: "balansuje na drabinie z wiatrowskazem", kutschstation: "brukuje dziedziniec stacji dyliżansów", alchemie: "muruje piec kuchni alchemicznej", malstube: "wstawia duże okno w pracowni malarskiej", maschinenhaus: "nituje kocioł w maszynowni", spritzenhaus: "wciąga dzwon na wieżę remizy", taubenhaus: "stawia gołębnik na słupie, a gołębie patrzą", bahnhof: "układa peron", gaswerk: "nituje zbiornik gazu", kassenhaus: "wmurowuje sejf w domu kasy", telegrafenamt: "wnosi baterie do urzędu telegraficznego", fotoatelier: "osadza szklany dach zakładu", imkerei: "zbija ule i już brzęczy", zoo: "wbija słupki płotu, głębiej niż w planie", kleingarten: "rozciąga sznurek pod grządki", barbierstube: "przykręca duży fotel do podłogi", sendehaus: "dokłada kolejny kawałek masztu", garage: "robi bramę dość szeroką, mierzoną dwa razy", tischlerei: "ustawia stół stolarski, który na razie się chwieje", badestelle: "wbija w dno rzeki pale na pomost", eiskeller: "kopie piwnicę i bardzo grubo ją obmurowuje", zahnstube: "przykręca fotel do podłogi, nie bez powodu", flugfeld: "stawia hangar i kosi pas do lądowania", konditorei: "wnosi piec, marmurowy blat i mnóstwo foremek", stadtpark: "kopie staw i sadzi wokół róże", sternwarte: "osadza kopułę na szynie", kaufhaus: "zawiesza windę na linie, bardzo ostrożnie", signalturm: "wnosi kamienie po bardzo wielu schodach", kinderstube: "przykręca bardzo mały wieszak", irrgarten: "sadzi żywopłot i musi przez niego przejść", springbrunnen: "układa brzeg basenu i sprawdza go, siadając", wasserturm: "nituje wielki zbiornik i przez chwilę nic nie słyszy", fundbuero: "stawia półki i gubi przy tym ołówek", schokofabrik: "ustawia miedziany kocioł i już oblizuje łyżkę", seilbahn: "wciąga bardzo długą linę na bardzo strome wzgórze", backofen: "muruje sklepienie pieca i ma glinę w obu uszach", uhrturm: "wnosi koło zębate na wieżę, stopień po stopniu", palmenhaus: "wstawia szyby w bardzo wysoką kopułę i nie patrzy w dół", redaktion: "wnosi biurko do redakcji i znajduje w szufladzie krzyżówkę", dampfersteg: "wbija w rzekę pale pod przystań parowca", tierarztpraxis: "wiesza na drzwiach weterynarza bardzo niski dzwonek, dla pacjentów", detektei: "wnosi do biura detektywa biurko z tajną skrytką", aquaedukt: "wkłada kamień w łuk akweduktu", botanik: "obkłada kamieniami okrągłą grządkę", teehaus: "stawia czerwony słup herbaciarni", express: "maluje wagon na wiśniowo", karawanserei: "muruje łuk karawanseraju", windmuehle: "wciąga skrzydło na nowy wiatrak", korbmacherei: "wkopuje koryto na wiklinę", altbauhof: "wnosi stare drzwi do składu", vermessung: "wnosi po schodach stół kreślarski, idealnie poziomo", hangbuehne: "wycina w zboczu stopnie z trawy", baggerhalle: "przykręca bardzo dużą łyżkę do bardzo długiego ramienia", skihuette: "niesie deski pod górę, wyjątkowo bez nart", rohrpost: "poleruje mosiężną rurę i coś do niej woła", riesenrad: "skręca szprychy i często spogląda w górę", kaeserei: "kopie piwnicę i chwali miły chłód", seifensiederei: "obmurowuje duży kocioł", saline: "kładzie długie panwie nad paleniskiem", papiermuehle: "montuje stępy i kadź", glockengiesserei: "kopie dół na dzwony", spielzeug: "robi półki dla kaczek", fernsprechamt: "rozplątuje bardzo długi drut", kino: "przykręca krzesła, rząd po rzędzie", remise: "robi bramę dość szeroką dla tramwaju", dynamo: "nawija miedziany drut, zwój za zwojem", sportplatz: "wyrównuje boisko i kłóci się o linię", hotel: "wiesza w hotelu żyrandol, trochę bardziej w lewo", theater: "przybija deski sceny", therme: "muruje baseny łaźni", muehlteich: "spiętrza staw młyński", schleuse: "zawiesza wrota śluzy",
    laternen: "stawia słupy z latarniami",
    wasserleitung: "układa gliniane rury",
  } as Record<string, string>,

  schoolWalk: "biegnie do szkoły",
  schoolDo: "uczy się w szkole (jako uczeń)",
  tannerWalk: "idzie do pracy",
  tannerDoElsewhere: "skrobie skóry",
  tannerWalkHome: "idzie do garbarni",
  apprenticeStory: (name, age, master, masterF) =>
    `${name} (${age}) pomaga ${masterF ? "mistrzyni" : "mistrzowi"} ${master}: rano szkoła, po południu warsztat.`,

  passSnowed: "Przełęcz zasypana śniegiem – żaden kupiec nie trafi do wsi.",
  arriveWalk: (trader) => (trader ? "prowadzi kryty wóz do wsi" : "idzie drogą z wędrownym kijem"),
  arriveDo: (trader) => (trader ? "rozstawia stragan na targu" : "rozgląda się po wsi"),
  visitName: (kind, lead, f, names) =>
    kind === "haendler" ? `Karawana ${lead}` : kind === "gelehrter" ? `${f ? "Wędrowna uczona" : "Wędrowny uczony"} ${lead}` : `${names.length > 1 ? "Wędrowni czeladnicy" : f ? "Wędrowna czeladniczka" : "Wędrowny czeladnik"} ${names.join(" i ")}`,
  arriveNews: (p) =>
    p.kind === "haendler" ? `Karawana kupców ${p.from} wtacza się do wsi z ${p.wagons} krytymi wozami: ${p.names.join(", ")}. Zostaną ${p.stay} ${dni(p.stay)} na targu i pytają przede wszystkim o ${p.want.length ? p.want.join(", ") : "wszystko, co wieś może oddać"}.`
      : p.kind === "gelehrter" ? `${p.name} przybywa ${p.from} do wsi i zamierza zostać ${p.stay} ${dni(p.stay)}. ${p.leadF ? "Ona" : "On"} zna rzeczy, o których tu jeszcze nie wiedzą.`
      : `${p.name} ${p.names.length > 1 ? "przychodzą" : "przychodzi"} ${p.from} drogą i ${p.names.length > 1 ? "szukają" : "szuka"} pracy na kilka dni.`,
  arriveLog: (name, from) => `Wizyta: ${name} (${from})`,
  lectureWalk: "idzie na plac wiejski, by opowiadać, co wie",
  lectureDo: (short) => (short ? `opowiada na placu: ${short}` : "opowiada o dalekich miastach"),
  lectureStory: (name, n, text, truth) =>
    `${name} opowiada na placu wiejskim, co wiadomo gdzie indziej (słucha ${n} ciekawskich): ${text}${truth ? "" : " (Czy to aby prawda?)"}`,

  tradeSituation: (p) =>
    `\nSytuacja: Karawana kupców ${p.from} stoi na targu. ${p.lead} oferuje za ${p.good} po ${p.price} ${talar(Number(p.price))} za sztukę (zwykła cena to ${p.usual}). ${p.zoll}% utargu idzie do skarbca wspólnoty jako cło targowe. ${p.name} ma ${p.coins} ${talar(p.coins)}.`,
  tradeQuestion: (name, f, job) => `Czy ${name} sprzedaje kupcom część tego, co ${f ? "wytworzyła" : "wytworzył"} jako ${job}?`,
  tradeYes: (good) => `sprzedaje kupcom ${good}`,
  tradeNo: "zatrzymuje towar we wsi",
  luxuryStory: (name, lead, item, spend) => `${name} kupuje u ${lead} ${item} za ${spend} ${talar(spend)}.`,
  councilBuy: (n, good, cost) => `Rada kupuje od karawany ${n} ${good} za ${cost} ${talar(cost)} – we wsi brakowało.`,
  cheatCaught: (a, lead, pct) => `${a} przyłapuje ${lead} na fałszywych wagach – kupiec chciał zapłacić ${pct}% za mało. Na targu podniósł się wielki krzyk.`,
  smuggleCaught: (a, good, warden, fine) =>
    `${a} chciał przemycić ${good} obok cła do kupców – ${warden ? `${warden.name} (${warden.f ? "wójtowa targowa" : "wójt targowy"}) to zauważył${warden.f ? "a" : ""}` : "sąsiad to zauważył"}. Kara: ${fine} ${talar(fine)}, a dobre imię przepadło.`,
  smuggleLog: (name, fine) => `Przemyt wykryty: ${name} (grzywna ${fine} ${talar(fine)})`,
  smuggleMemory: (good) => `Sprzedano ${good} kupcom bez płacenia cła. Nikt tego nie zauważył.`,
  saleMemory: (n, good, lead, total, zoll) => `Sprzedano ${n} ${good} kupcowi ${lead} za ${total} ${talar(total)}${zoll > 0 ? ` (${Math.round(zoll)} ${talar(Math.round(zoll))} cła)` : ""}.`,
  saleStory: (a, n, good, total, zoll, haggle) =>
    `${a} sprzedaje ${n} ${good} karawanie: ${total} ${talar(total)}${haggle > 0 ? " po ciężkim targowaniu" : haggle < 0 ? ", nieco poniżej wartości" : ""}${zoll > 0 ? `, z czego ${Math.round(zoll)} ${talar(Math.round(zoll))} cła targowego dla skarbca` : ""}.`,
  tradeWalk: (good) => `przynosi ${good} na targ`,
  tradeDo: (lead, good) => `targuje się z ${lead} o ${good}`,
  leaveTrader: (p) =>
    `${p.name} rusza dalej. ${p.goods.length ? `Ludzie sprzedali ${p.goods.slice(0, 4).join(", ")} – za ${p.taler} ${talar(p.taler)}, z czego ${p.zoll} ${talar(p.zoll)} cła trafiło do skarbca` : "Handlu tym razem niewiele było"}${p.smuggled ? `; towar ${p.smuggled} ${plN(p.smuggled, "raz", "razy", "razy")} przemknął obok cła` : ""}${p.caught ? `; oszustwo lub przemyt wykryto ${p.caught} ${plN(p.caught, "raz", "razy", "razy")}` : ""}.${p.stayer ? ` ${p.stayer} jednak zostaje we wsi.` : ""}`,
  leaveOther: (p) =>
    `${p.name} rusza dalej.${p.ideas.length ? ` Zostaje temat do rozmów: ${p.ideas.join(", ")}.` : ""}${p.stayer ? ` ${p.stayer} jednak zostaje i chce się tu osiedlić.` : ""}`,
  leaveLog: (name, goods, taler, zoll) =>
    `${name}: ${goods.length ? `sprzedano ${goods.slice(0, 5).join(", ")}` : "prawie bez handlu"} – ${taler} ${talar(taler)}, cło ${zoll} ${talar(zoll)}`,
  stayedLog: (name, job, from) => `Osiedlenie: **${name}** (${job}, ${from})`,

  townDebate: (pop) => `W karczmie robi się głośno: mieszkańców jest już ${pop} – więcej niż w niejednym miasteczku targowym. Czy prosić pana o prawa miejskie? Rada wiejska ma zdecydować.`,
  charterChron: "Posłaniec pana przynosi opieczętowany dokument: wieś otrzymała **prawa miejskie**! Może mieć targ, zbudować mur i wybiera burmistrza. Dzwony biją cały wieczór.",
  charterLog: "**Prawa miejskie** nadane",
  electedChron: (p) =>
    `${p.again ? "Ponownie wybrano" : "Wybrano"}: ${p.name} na ${p.f ? "burmistrzynię" : "burmistrza"} (${p.tally}).${p.loser ? ` ${p.loser} przyjmuje porażkę ${p.hard ? "ciężko" : "spokojnie"}.` : ""}`,
  electedLog: (again, f, name, votes) => `${again ? "Ponownie wybrano" : "Wybrano"}: ${f ? "burmistrzynię" : "burmistrza"} **${name}** (${votes} ${plN(votes, "głos", "głosy", "głosów")})`,
  electedMemory: (again) => (again ? "Wybrano mnie ponownie na burmistrza!" : "Wybrano mnie na burmistrza."),
  electionDispute: " o wybór burmistrza",
  elderMemory: (name) => `Dawniej słuchano starszych. Teraz ${name} przemawia za wszystkich.`,
  officeMemory: (title) => `Jestem teraz: ${title}.`,
  officeStory: (name, title) => `${name} zostaje: ${title} miasta.`,
  officeLog: (title, name) => `Nowy urząd: ${title} – ${name}`,
  conflictElder: (el, m) => `${el}, najstarszy, zarzuca ${m}, że rządzi ponad głowami starszych. „Dawniej rada decydowała, a nie jeden człowiek sam!”`,
  conflictElderWhy: " o przewodnictwo w radzie",
  conflictGuild: (mayorF, m, zm) => `Cech rzemieślników żąda od ${mayorF ? "burmistrzyni" : "burmistrza"} ${m} prawa do trzymania obcych rzemieślników z dala od targu. ${zm} grozi strajkiem.`,
  conflictGuildWhy: " o prawa cechu",
  conflictToll: (c, vogt) => `${c} narzeka na ${vogt}: cło targowe zjada cały zysk. Czy nie należy go obniżyć?`,
  conflictTollWhy: " o cło targowe",
  conflictWall: (f, m) => `Rolnicy szemrzą: zamiast doglądać pól mają harować przy murze miejskim. ${f} mówi to ${m} prosto w twarz.`,
  conflictWallWhy: " o przymusową pracę przy murze",
  conflictTreasury: (m) => `${m} lamentuje nad pustym skarbcem miejskim i chce podnieść cło targowe.`,

  apprenticeLabel: (f, job, master, young) => `${f ? "Uczennica" : "Uczeń"}: ${job}${master ? ` u ${master}` : ""}${young ? " (rano szkoła)" : ""}`,
  visitLabel: (name, from) => `${name} (${from})`,
  personaOffice: (amt, isMayor) => `Pełni urząd: ${amt}${isMayor ? " – prowadzi miasto, odpowiada za skarbiec, budowle i targ" : ""}`,
  personaPassing: (besuch) => `Jest tylko w drodze: ${besuch}`,
  personaStayed: "Przybył z karawaną i został",
  headlines: [
    [(t) => /epok/.test(t), "Nowa epoka się zaczyna"],
    [(t) => /prawa miejskie/i.test(t), "Prawa miejskie dla naszej wsi!"],
    [(t) => /burmistrz/i.test(t) && /[Ww]ybran/.test(t), "Miasto zagłosowało"],
    [(t) => /[Kk]arawan/.test(t), "Kupcy na targu"],
    [(t) => /Wędrown\w* uczon|co wiadomo gdzie indziej/.test(t), "Wiedza z dalekich stron"],
    [(t) => /Nowa wiedza otwiera/.test(t), "Nowa wiedza, nowe drogi"],
    [(t) => /wspólnych robót|Ukończono: /.test(t), "Zbudowane razem"],
    [(t) => /[Pp]rzemy|obok cła/.test(t), "Przemyt na targu"],
  ] as [(t: string) => boolean, string][],
  reportEra: (era, laws, total, next) => `Epoka: ${era}; ${laws} z ${total} praw natury odkryto${next ? `; następne: ${next}` : ""}`,
  reportBuilding: (list) =>
    `Wspólne roboty w toku: ${list.map((p) => `${p.name} ${p.pct}%${p.missing.length ? ` (brakuje: ${p.missing.join(", ")})` : ""}`).join("; ")}`,
  reportTrade: (verkauf, zoll, pct) => `Handel z obcymi kupcami: mieszkańcy zarobili ${verkauf} ${talar(verkauf)}, **${zoll} ${talar(zoll)} cła targowego** (${pct}%) trafiło do skarbca`,
  reportApprentices: (n, school) => `Uczniowie poniżej 17 lat: ${n} (${school} z nich nadal chodzi rano do szkoły)`,
  reportTown: (day, year, mayor, offices) => `Miasto od dnia ${day} w roku ${year}; Burmistrz: ${mayor}; Urzędy: ${offices}`,
};

export const T = tx({ en, de, pl });
