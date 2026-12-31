import { tx } from "../../shared/i18n.ts";

// Text of the monthly/annual reports (monatsbericht.ts): report sentences, section titles, markdown labels,
// the prompt of the "talk" analysis and the word lists used to compare dialogue talk with the simulation.
// The regexes that read the chronicle (council votes, weddings, crisis/routine/notable keywords) must match the
// chronicle texts written in the same language.

type Sex = "f" | "m";
type Kw = { term: string; re: string };

const en = {
  /** old-English style month names, aligned with the village calendar (the year starts in spring) */
  months: ["Lenting", "Eastermonth", "Merrymonth", "Fallowmonth", "Haymonth", "Reapmonth", "Partingmonth", "Yellowmonth", "Fogmonth", "Yulemonth", "Frostmonth", "Snowmonth"] as string[],
  someone: "someone",
  and: " and ",
  masterFallback: "master",
  projects: { brunnen: "new well", kornspeicher: "granary", bruecke: "new bridge", palisade: "palisade at the forest edge" } as Record<string, string>,
  placeKinds: { timber: "timber grove", spring: "spring", scenic: "beauty spot", ruins: "ruin", fertile: "fertile land", berries: "berry patch", mushrooms: "mushroom ground", hunting: "hunting ground", fishing: "fishing ground", clay: "clay deposit", stone: "quarry", ore: "ore deposit" } as Record<string, string>,
  placeKindFallback: "place",
  houseWork: { anbau: "extensions", streichen: "paint jobs", reparieren: "repairs", hof: "yard improvements", zeichen: "guild signs", blumen: "flower boxes", stockwerk: "second storeys", dach: "new tiled roofs" } as Record<string, string>,
  goods: { holzkohle: "charcoal", erz: "ore", eisen: "iron", werkzeug: "tools", naegel: "nails", spiesse: "spears" } as Record<string, string>,
  moods: ["exuberant", "content", "mixed", "subdued", "gloomy"] as string[], // m > 0.6, 0.45, 0.3, 0.15, below

  // --- reading the chronicle (texts written by the other modules in this language)
  /** the village council's vote: title, verdict word, yes, no */
  councilRe: /^Village council: “(.+?)” – (passed|rejected) by (\d+):(\d+)\./,
  councilPassed: (verdict: string): boolean => verdict === "passed",
  /** campaign leaders named after a vote: groups 1+2 (for/against) or 3 (led by) */
  campsRe: /(?:\. |^)([^.]+?) argued mainly in favour, ([^.]+?) against\.|Led by ([^.]+)\./,
  /** discovery entries about experiments before witnesses */
  experimentRe: /show once and for all whether|experiment/i,
  crisisRe: /^(Failed harvest|Fire|Wolves in the forest|A plague|Flood|A wolf attacked)|banished/,
  routineRe: /^(A full house|Sunday service|Village council:|Village court, presided|Word gets around|The word has got around)|these days|seeks counsel in the church|drowns (her|his) sorrows at the inn|is already in the village|explores the area|have become good friends|has seemed downcast for days/,
  bigRe: /fire|burns|wolves|wolf|plague|flood|failed harvest|banished|topping-out|new priest|tax collector|missing|found|merchant train|itinerant preacher|pilgrim|stargazer|juggler|philosopher|master of arithmetic|for the first time|first time|master|apprentice|founded|bridge|well\b|granary|palisade|clearing|ore mine|charcoal stack|accident|theft|stolen|brawl|slain|the Being|altar|miracle|midnight at|college|widowmaker|thieves' guild|night watch|era|town charter|mayor|caravan|travelling scholar|Achieved:|New knowledge unlocked|smuggling|interest|bailiff|distraint|billeted|privilege|fair|kermis|harvest festival|shooting festival|lantern market|endowed|falls into disrepair|general store/i,
  seasonStartRe: /^(Spring|Summer|Autumn|Winter) /,
  /** the "Day N: " prefix of a "notable" entry and how to strip it again */
  dayPrefix: (day: number) => `Day ${day}: `,
  dayPrefixRe: /^Day \d+: /,

  // --- section titles
  sectionTitles: {
    aemter: "New jobs & offices", rat: "Decisions & rules", bauten: "Buildings & places", wissen: "Knowledge & superstition",
    wirtschaft: "Economy", volk: "Population", seelen: "Souls & mood", besonderes: "Of note",
  } as Record<string, string>,

  // --- population
  travelItem: (name: string, job: string, returned: boolean) => `${name} (${job}) ${returned ? "has returned" : "has moved on"}`,
  more: (k: number) => ` and ${k} more`,
  inhabitants: (n: number, delta: string) => `Inhabitants: ${n} (${delta})`,
  births: (n: number, names: string) => `${n === 1 ? "Born" : `${n} births`}: ${names}`,
  came: (list: string, more: boolean) => `Arrived: ${list}${more ? " …" : ""}`,
  cameShort: (n: number, first: string) => (n === 1 ? `${first} moved here` : `${n} newcomers moved here`),
  diedEntry: (name: string, age: number, cause: string) => `${name} (${age} y., ${cause})`,
  died: (list: string) => `Died: ${list}`,
  left: (list: string) => `Departed: ${list}`,
  leftEntry: (name: string, cause: string) => `${name} (${cause})`,
  leftShort: (n: number, first: string) => (n === 1 ? `${first} left the village` : `${n} left the village`),
  weddings: (n: number) => (n === 1 ? "One wedding" : `${n} weddings`),

  // --- jobs & offices
  newJob: (first: boolean, job: string, holders: string) => `${first ? "New trade in the village" : "Filled again"}: **${job}** – ${holders}${first ? " (for the very first time)" : ""}`,
  newJobShort: (first: boolean, job: string, holders: string) => `${first ? "for the first time" : "again"} a ${job} in the village (${holders})`,
  noMore: (job: string, last: string) => `No ${job} in the village any more (last: ${last})`,
  noMoreShort: (job: string) => `the village has no ${job} any more`,
  newInOffice: (name: string, job: string, prev: string) => `New in office: ${name} is ${job} (before: ${prev})`,
  newInOfficeShort: (name: string, job: string) => `${name} is the new ${job}`,
  jobChanges: (list: string, more: boolean) => `Change of trade: ${list}${more ? " …" : ""}`,
  jobGrown: (list: string, more: boolean) => `Started working life: ${list}${more ? " …" : ""}`,
  retired: (names: string) => `Retired to the elders' cottage: ${names}`,
  apprStarted: (list: string) => `New apprenticeship begun: ${list}`,
  apprStartedShort: (n: number) => (n === 1 ? "a new apprenticeship began" : `${n} new apprenticeships began`),
  apprDone: (list: string) => `Apprenticeship completed: ${list}`,
  master: (name: string, title: string, prev: string | undefined) => `Master title: ${name} is now ${title}${prev !== undefined ? ` (before: ${prev})` : ""}`,
  masterShort: (name: string, title: string) => `${name} became ${title}`,
  newChronicler: (name: string) => `New chronicler of the village gazette: ${name}`,
  speakers: (list: string) => `Spokespeople in the village council: ${list}`,

  // --- decisions & rules
  councilItem: (day: number, title: string, verdict: string, yes: string, no: string) => `Day ${day}: “${title}” – **${verdict}** (${yes}:${no})`,
  councilShort: (title: string) => `the village council agreed: “${title}”`,
  tax: (a: number, b: number) => `Levy for the common fund: ${a} % → **${b} %**`,
  strangers: (allowed: boolean): string => (allowed ? "Rule: Strangers are welcome in the village again." : "Rule: **Strangers are turned away.**"),
  strangersShort: (allowed: boolean): string => (allowed ? "strangers are welcome again" : "strangers are now turned away"),
  poorRelief: (on: boolean): string => (on ? "Rule: **Poor relief** from the common fund introduced." : "Rule: Poor relief abolished."),
  poorReliefShort: (on: boolean): string => (on ? "there is poor relief now" : "poor relief was abolished"),
  refuseTax: (on: boolean): string => (on ? "Rule: The village **refuses the lord its taxes**." : "Rule: The village pays the lord its taxes again."),
  conscienceFreedom: (on: boolean): string => (on ? "Rule: **Freedom of conscience** decreed." : "Rule: Freedom of conscience repealed."),
  conscienceFreedomShort: (on: boolean): string => (on ? "freedom of conscience was decreed" : "freedom of conscience was repealed"),
  ration: (level: number) => (level > 0 ? `Food is **rationed** (level ${level}).` : "Rationing is lifted."),
  court: (court: number, ban: number, fights: number, thefts: number, caught: number, recon: number) => {
    const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    return `Village court: ${pl(court, "trial", "trials")}${ban ? `, ${pl(ban, "banishment", "banishments")}` : ""}; ${pl(fights, "brawl", "brawls")}, ${pl(thefts, "theft", "thefts")} (${caught} solved), ${pl(recon, "reconciliation", "reconciliations")}`;
  },

  // --- buildings & places
  built: (name: string, kind: string | undefined) => `Newly built: **${name}**${kind !== undefined ? ` (${kind})` : ""}`,
  builtShort: (name: string) => `${name} was built`,
  vanished: (name: string) => `Vanished: ${name}`,
  projectStarted: (p: string) => `Community project begun: ${p}`,
  projectStartedShort: (p: string) => `work on the ${p} began`,
  projectDone: (p: string) => `Community project finished: **${p}**`,
  projectDoneShort: (p: string) => `the ${p} is finished`,
  pitOpen: "The ore mine is open.",
  discovered: (name: string, kind: string, by: string | undefined) => `Discovered: **${name}** (${kind})${by ? `, found by ${by}` : ""}`,
  discoveredShort: (name: string, by: string | undefined) => `${by ?? "someone"} discovered ${name}`,
  cleared: (name: string) => `Cleared and made arable: ${name}`,
  clearedShort: (name: string) => `${name} was cleared`,
  fields: (a: number, b: number) => `Arable land: ${a} → ${b} fields`,
  known: (a: number, b: number) => `Explored land: ${a} % → ${b} %`,
  houseWorkLine: (list: string) => `On the houses: ${list}`,
  houseWorkEntry: (n: number, what: string) => `${n} ${what}`,

  // --- knowledge & superstition
  lawNew: (t: string) => `Newly recognised (true): **${t}**`,
  lawNewShort: (t: string) => `it is now known that ${t}`,
  lawLost: (t: string) => `Forgotten: ${t} – nobody is convinced any more`,
  hypNew: (t: string, truth: boolean) => `New teaching of the stargazer: “${t}” (${truth ? "actually true" : "not true"})`,
  superstitionSpread: (t: string, n: number) => `Superstition spreads: “${t}” (${n} convinced)`,
  superstitionSpreadShort: (t: string) => `new superstition: ${t}`,
  superstitionGone: (t: string, a: number, b: number) => `Superstition given up: “${t}” (${a} → ${b})`,
  superstitionGoneShort: (t: string) => `people no longer believe: ${t}`,
  experiments: (n: number) => `${n} experiment${n > 1 ? "s" : ""} before witnesses`,
  camps: (sk: number, dSk: string, hu: number, dHu: string) => `Camps: ${sk} skeptics (${dSk}), ${hu} keepers of the old knowledge (${dHu})`,

  // --- economy
  treasury: (t: number, dt: string, w: number, dw: string) => `Common fund: ${t} coins (${dt}); coins held by the people: ${w} (${dw})`,
  stores: (food: number, d: string, days: number) => `Stores: ${food} (${d}), enough for about ${days} days`,
  smithy: (tools: number, spears: number, repairs: number, avg: number, dAvg: string, hardened: boolean) =>
    `Smithy: ${tools} new tools, ${spears} spears, ${repairs} repairs; average tool quality ${avg} % (${dAvg})${hardened ? "; **hardened steel for the first time**" : ""}`,
  smithyGoods: (list: string) => `Smithy stock: ${list}`,
  smithyGoodEntry: (good: string, n: number, d: string) => `${good} ${n} (${d})`,
  grainBought: (n: number) => `Grain bought from outside ${n}×`,
  festivals: (n: number) => `${n} village festival${n > 1 ? "s" : ""} celebrated`,

  // --- souls & mood
  travelling: (list: string) => `On the road: ${list}`,
  scaleItem: (b0: number, b1: number, dir: "light" | "shadow" | "calm") =>
    `Scales of souls: ${b0} → **${b1}** – the scales ${dir === "light" ? "tip towards the light" : dir === "shadow" ? "tip towards the shadow" : "stay almost still"}`,
  scaleShort: (dir: "light" | "shadow" | "calm") => `the scales of souls ${dir === "light" ? "tip towards the light" : dir === "shadow" ? "tip towards the shadow" : "stay almost still"}`,
  scaleCounts: (l: number, dl: string, m: number, s: number, ds: string) => `Light ${l} (${dl}), middle ${m}, shadow ${s} (${ds})`,
  moodLine: (mood: string, m: number, d: string, tension: number, feuds: number) => `Mood: ${mood} (${m}, ${d}); tension in the village ${tension}; open feuds ${feuds}`,

  // --- annual report
  /** q: 0 spring … 3 winter */
  title: (q: number, year: number): string => `Season report: ${["spring", "summer", "autumn", "winter"][q]}, year ${year}`,
  introQuarter: (q: number, year: number, partial: boolean, fromDay: number, pop: number, delta: string) => `At the end of ${["spring", "summer", "autumn", "winter"][q]} in year ${year}${partial ? ` (reporting from day ${fromDay})` : ""} the village counted ${pop} people (${delta}).`,
  introNew: (list: string) => `New this season: ${list}.`,
  introNoNew: "There were no great innovations this season.",
  introCrises: (list: string) => `Hard hours: ${list}.`,
  introStores: (days: number, mood: string) => `The stores will last about ${days} days, the mood is ${mood}.`,
  dateLabel: (y0: number, d0: number, y1: number, d1: number) => (y0 === y1 ? `Year ${y0}, day ${d0}–${d1}` : `Year ${y0} day ${d0} – year ${y1} day ${d1}`),
  factLabels: { inhabitants: "Inhabitants", birthsDeaths: "Births / deaths", movers: "Arrivals / departures", stores: "Stores", treasury: "Common fund", mood: "Mood", scales: "Scales of souls", jobs: "Trades" },
  factInhabitants: (pop: number, delta: string) => `${pop} (${delta})`,
  factStores: (food: number, days: number) => `${food} (≈ ${days} days)`,
  factTreasury: (n: number) => `${n} coins`,

  // --- retrospective (first report)
  rbTitle: (year: number) => `Retrospective: the village in year ${year}`,
  rbDateLabel: (year: number, day: number) => `As of: year ${year}, day ${day}`,
  rbIntro: (day: number, year: number, pop: number, jobs: number, built: number) =>
    `This is the first report and therefore a retrospective: it records what the village has on day ${day} of year ${year}. ` +
    `${pop} people live here, ${jobs} trades are practised, ${built} community projects stand. From now on a report on the innovations follows every season.`,
  rbJobs: (list: string, children: number) => `Trades: ${list}; plus ${children} children`,
  rbOffices: (list: string) => `Offices and special roles: ${list}`,
  rbRolesOrigin: "Where the roles come from: night watchman, healer, hunter and weaver are ready as trades in the simulation – the villagers filled them themselves when the village needed them (apprenticeship with a master). Charcoal burners and miners came with the smithy chain; juggler, philosopher, master of arithmetic and stargazer came as special figures who moved in.",
  rbChronicler: (name: string) => `Chronicler of the village gazette: ${name}`,
  rbMasters: (list: string) => `Master titles: ${list}`,
  rbAppr: (list: string) => `In apprenticeship: ${list}`,
  rbPriest: (name: string) => `The village court is presided over by Father ${name}. A mayor, reeve or village headman does **not** exist in the simulation – the village council is the assembly of all adults.`,
  rbRules: (tax: number, strangers: boolean, poor: boolean, refuse: boolean, conscience: boolean, ration: number) =>
    `Levy for the common fund: ${tax} %; strangers ${strangers ? "welcome" : "are turned away"}; poor relief ${poor ? "yes" : "no"}; tax refusal ${refuse ? "yes" : "no"}; freedom of conscience ${conscience ? "yes" : "no"}; rationing ${ration > 0 ? `level ${ration}` : "none"}`,
  rbCouncil: (year: number, day: number, title: string, verdict: string, yes: string, no: string) => `Y${year} D${day}: “${title}” – ${verdict} (${yes}:${no})`,
  rbSoFar: (councils: number, courts: number, banished: number, recon: number) => `So far: ${councils} council sittings, ${courts} court cases, ${banished} banishments, ${recon} reconciliations`,
  rbBuildings: (list: string, houses: number) => `Buildings: ${list}; plus ${houses} dwelling houses`,
  rbProjectsBuilt: (list: string) => `Community projects: ${list}`,
  rbProjectsUnder: (list: string) => `Under construction: ${list}`,
  rbPlaces: (list: string) => `Discovered places: ${list}`,
  rbPlaceEntry: (name: string, kind: string, cleared: boolean) => `${name} (${kind}${cleared ? ", cleared" : ""})`,
  rbExplored: (p: number, fields: number) => `Explored: ${p} % of the land; ${fields} fields`,
  rbHouseWork: (list: string) => `So far on the houses: ${list}`,
  rbLaws: (list: string) => `Known knowledge (true): ${list}`,
  rbSuperstition: (list: string) => `Widespread superstition: ${list}`,
  rbSuperEntry: (t: string, n: number) => `${t} (${n})`,
  rbStargazer: (list: string) => `Raised by the stargazer: ${list}`,
  rbStargazerEntry: (t: string, truth: boolean) => `${t}${truth ? " (true)" : ""}`,
  rbCamps: (sk: number, hu: number) => `Camps: ${sk} skeptics, ${hu} keepers of the old knowledge`,
  rbTreasury: (t: number, w: number, food: number, days: number) => `Common fund ${t} coins; coins held by the people ${w}; stores ${food} (≈ ${days} days)`,
  rbSmithy: (goods: string, tool: number, hardened: boolean) => `Smithy: ${goods}; tool quality ${tool} %${hardened ? ", hardened steel known" : ""}`,
  rbPopulation: (n: number, births: number, deaths: number, arrived: number, departed: number) => `${n} inhabitants; so far ${births} births, ${deaths} deaths; ${arrived} arrivals, ${departed} departures`,
  rbDivine: (list: string) => `Divine view: ${list} are in truth an angel and a demon in disguise; the scales of souls measure which way the village leans.`,
  rbScales: (b: number, l: number, m: number, s: number) => `Scales of souls ${b} (light ${l}, middle ${m}, shadow ${s})`,
  rbMood: (mood: string, m: number, tension: number, feuds: number) => `Mood ${mood} (${m}); tension ${tension}; open feuds ${feuds}`,

  // --- "talk" analysis (dialogues that mention things the simulation does not have)
  realList: "priest (also presides over the village court), teacher, night watchman, healer, hunter, weaver, charcoal burner, miner, smith, miller, baker, innkeeper, pedlar, farmer, woodcutter, scholars, retired elders, chronicler (writes the village gazette), " +
    "master titles (master farmer, master smith …), apprenticeship/apprentice/journeyman, juggler, philosopher, master of arithmetic, stargazer, pilgrim, travelling merchant, " +
    "village council (assembly of all adults, votes on motions), village court (atonement, pillory, banishment), feuds, common fund with levy, poor relief, alms and donations, taking in or turning away strangers, " +
    "festivals (spring festival, summer festival, harvest thanksgiving, church fair, festival of lights, weddings, topping-out), church service and sermon, pilgrimage to the mountain chapel, " +
    "well, granary, bridge, palisade, church, school, inn, market, mill, bakery, smithy, graveyard, charcoal burning/charcoal stack, ore mine, smelting furnace, clearing of new fields, rationing, grain purchase, merchant trains, lord of the manor with tax collector, " +
    "experiments before witnesses, superstition and herb lore, amulets, star-gazing, weather forecasts",
  realStems: ["priest", "father", "teacher", "schoolmaster", "watchman", "night watch", "healer", "hunter", "weaver", "charcoal", "miner", "smith", "miller", "baker", "innkeeper", "landlord", "pedlar", "merchant", "trader", "farmer", "woodcutter", "scholar",
    "retired", "chronicler", "gazette", "newspaper", "master", "apprentice", "journeyman", "juggler", "philosopher", "mathematician", "stargazer", "astrologer", "pilgrim", "village council", "council of", "assembly", "village meeting",
    "village court", "court", "judge", "atonement", "pillory", "banish", "feud", "treasury", "common fund", "levy", "tax", "poor relief", "alms", "donation", "stranger", "festival", "wedding", "topping-out",
    "service", "sermon", "pilgrimage", "chapel", "well", "granary", "bridge", "palisade", "church", "school", "tavern", "jug", "market", "mill", "bakery", "graveyard", "charcoal stack", "ore mine",
    "bloomery", "scales of souls", "brawl", "scuffle", "merchant train", "caravan", "lord of the manor", "clearing", "ration", "grain purchase", "experiment", "superstition", "amulet", "herb", "forecast"] as string[],
  /** generic words that are no invention (only dropped on an exact match: "parish council" stays) */
  realExact: ["community", "authority", "authorities", "village", "scales", "lord", "lords", "order", "rules", "law", "duty", "work", "burden", "burdens", "money", "coins"] as string[],
  /** talk-only terms watched every month (no AI needed): none of these exists in the simulation. re = regex source */
  watch: [
    { term: "Mayor", re: "mayor" }, { term: "Reeve", re: "reeve" }, { term: "Headman (village headman)", re: "(village )?headman" }, { term: "Council of elders", re: "council of (the )?elders|elders'? council" },
    { term: "Parish council", re: "(parish|municipal|town) council" }, { term: "Guild", re: "guild" }, { term: "Militia", re: "militia|civic guard|village guard" }, { term: "Interest", re: "usury|interest (on|rate|charge)|charg\\w* interest|pay\\w* interest" }, { term: "Toll", re: "toll (road|gate|house|keeper|collector)|customs (duty|house)|pay\\w* (a |the )?toll" }, { term: "Tithe", re: "tithe" }, { term: "Market day", re: "market day" },
    { term: "Midwife", re: "midwife" }, { term: "Bath-keeper", re: "bath-?keeper|barber-surgeon" }, { term: "Apothecary", re: "apothecar" }, { term: "Library", re: "librar" }, { term: "Monastery", re: "monaster|abbey|convent|cloister" }, { term: "Infirmary / poorhouse", re: "infirmary|poorhouse|almshouse|hospital" }, { term: "Brewery", re: "brewery|brewhouse" },
    { term: "Scribe", re: "scribe" }, { term: "Alderman", re: "alderman|lay judge" }, { term: "Dungeon", re: "dungeon|gaol|jail" }, { term: "Forced labour", re: "corv[eé]e|forced labou?r|boon work" }, { term: "Village ordinance", re: "village (ordinance|bylaw)" }, { term: "Commons", re: "the commons|common land" },
    { term: "Master's certificate", re: "master'?s (certificate|letter|diploma)" }, { term: "Compulsory labour", re: "compulsory (labou?r|work)|duty to work|bound to work" },
  ] as Kw[],
  /** words that hint at institutions/rules in a dialogue (sampling for the talk analysis) */
  instRe: /(?<![a-z])(council|ordinance|law|duty|office|custom|assembly|elect|interest|tithe|toll|mayor|reeve|headman|elders?|guild|authorit|parish|rule|regulation|oath|right to)/i,
  gerede: {
    system: "You are helping the game master of a village simulation (a village in the Middle Ages). The conversations of the villagers are written by a language model, and in them the villagers often invent offices, councils, levies, rules or customs that do not exist in the simulation at all (for example a mayor, a council of elders, a guild, an interest charge or compulsory labour). Exactly these inventions are what you must find. Answer only with JSON, in English.",
    user: (real: string, shown: number, all: number, sample: string, extra: string) =>
      `These things EXIST in the simulation, they do NOT count: ${real}.\n\n` +
      `CONVERSATIONS (excerpt, ${shown} of ${all} from this period):\n${sample}\n\n` +
      `TASK: Name up to 6 invented offices, councils, institutions, levies, rules, customs or ideas that the villagers talk about in these conversations and that are NOT in the list above. ` +
      `No persons, no feelings, no quarrels, no superstition. Better fewer, but only real inventions that appear verbatim in the conversations.\n` + extra,
    polish: (month: string, bullets: string) => `ADDITION "einleitung": From these bullet points write 2–4 lively, factual sentences in the tone of a village chronicler (your own wording – do NOT begin with “In ${month}” and do not copy any bullet point literally; no further facts; take numbers and names over exactly):\n${bullets}\n`,
    answer: (polish: boolean) => `\nAnswer as JSON: {${polish ? `"einleitung":"...",` : ""}"gerede":[{"begriff":"name","art":"office|council|institution|levy|rule|custom|idea","was":"one short sentence: what people say about it","stichwort":"one word exactly as it appears in the conversations"}]}`,
    /** the keyword must be a noun-like term (German: capitalised, not an infinitive); English has no such mark */
    termOk: (_keyword: string, _term: string) => true,
    /** clean the model's description */
    cleanWas: (s: string) => s.replace(/,? although .*$/, "").replace(/\s*\((?:not )?(?:in|on) the list[^)]*\)/g, ""),
  },

  // --- markdown
  tagMd: { neu: "**New:** ", weg: "**Gone:** ", plus: "▲ ", minus: "▼ ", info: "" } as Record<string, string>,
  mdTalkTitle: "What the village talked about",
  mdGossipTitle: "What the village talks about (only in talk, not in the simulation)",
  mdTalkEntry: (term: string, art: string | undefined, was: string, n: number, example: string | undefined) =>
    `- **${term}**${art ? ` (${art})` : ""} – ${was} *(in ${n} conversation${n === 1 ? "" : "s"})*${example ? `\n  > ${example}` : ""}`,
  mdStatus: { pending: "*The analysis of the conversations is still running …*", off: "*Without AI there is no analysis of the conversations – only the keyword count below.*", none: "*No or too few conversation logs from this period.*", failed: "*The AI analysis failed.*", nothing: "*Nothing new in the talk.*" },
  mdKeywords: (dialogues: number, list: string) => `**Keywords** (conversations mentioning them, of ${dialogues}): ${list}`,
  mdFooter: (introAi: boolean, kiGossip: boolean) => `-# Generated from the simulation${introAi ? "; introduction and talk analysis with Nemotron" : kiGossip ? "; talk analysis with Nemotron" : ""}.`,

};

const de: typeof en = {
  months: ["Lenzing", "Ostermond", "Wonnemond", "Brachet", "Heuert", "Ernting", "Scheiding", "Gilbhart", "Nebelung", "Julmond", "Hartung", "Hornung"],
  someone: "jemand",
  and: " und ",
  masterFallback: "Meister",
  projects: { brunnen: "neuer Brunnen", kornspeicher: "Kornspeicher", bruecke: "neue Brücke", palisade: "Palisade am Waldrand" },
  placeKinds: { timber: "Bauholzhain", spring: "Quelle", scenic: "schöner Ort", ruins: "Ruine", fertile: "fruchtbares Land", berries: "Beerenplatz", mushrooms: "Pilzplatz", hunting: "Jagdgrund", fishing: "Fischgrund", clay: "Lehmvorkommen", stone: "Steinbruch", ore: "Erzvorkommen" },
  placeKindFallback: "Ort",
  houseWork: { anbau: "Anbauten", streichen: "Anstriche", reparieren: "Ausbesserungen", hof: "Hof-Ausbauten", zeichen: "Zunftzeichen", blumen: "Blumenkästen", stockwerk: "zweite Stockwerke", dach: "neue Ziegeldächer" },
  goods: { holzkohle: "Holzkohle", erz: "Erz", eisen: "Eisen", werkzeug: "Werkzeug", naegel: "Nägel", spiesse: "Spieße" },
  moods: ["ausgelassen", "zufrieden", "durchwachsen", "gedrückt", "düster"],

  councilRe: /^Dorfrat: „(.+?)“ – (angenommen|abgelehnt) mit (\d+):(\d+)\./,
  councilPassed: (verdict) => verdict === "angenommen",
  campsRe: /Dafür warb vor allem ([^,]+), dagegen ([^.]+)\.|Angeführt von ([^.]+)\./,
  experimentRe: /zeigen, ob|Versuch/,
  crisisRe: /^(Missernte|Feuer|Wölfe im Wald|Seuche|Hochwasser|Ein Wolf hat)|verbannt/,
  routineRe: /^(Volles Haus|Sonntagsgottesdienst|Dorfrat:|Dorfgericht unter|Es spricht sich herum|Es hat sich herumgesprochen)|ist dieser Tage|sucht in der Kirche|ertränkt im Gasthaus|ist schon im Dorf|erkundet die Gegend|sind gute Freunde|wirkt seit Tagen/,
  bigRe: /Feuer|brennt|Wölfe|Wolf|Seuche|Hochwasser|Flut|Missernte|verbannt|Richtfest|neuer Pfarrer|neue Pfarrer|Steuereintreiber|vermisst|gefunden|Händlerzug|Wanderprediger|Pilger|Sterndeuterin|Gaukler|Philosoph|Rechenmeister|zum ersten Mal|erstmals|Meister|Lehre|gegründet|Brücke|Brunnen|Kornspeicher|Palisade|Rodung|Erzgrube|Meiler|Unfall|Diebstahl|gestohlen|Handgreiflichkeit|erschlagen|Wesen|Altar|Wunder|Mitternacht am|Kollegium|Witwenmacher|Diebesgilde|Nachtwache|Zeitalter|Stadtrecht|Bürgermeister|Karawane|Wandergelehrte|Geschafft:|Neues Wissen eröffnet|Schmuggel|Zins|Vogt|Pfändung|einquartiert|Privileg|Jahrmarkt|Kirmes|Erntefest|Schützenfest|Lichtermarkt|Gestiftet|verfällt|Krämerladen/,
  seasonStartRe: /^(Der Frühling|Der Sommer|Der Herbst|Der Winter)/,
  dayPrefix: (day) => `Tag ${day}: `,
  dayPrefixRe: /^Tag \d+: /,

  sectionTitles: {
    aemter: "Neue Berufe & Ämter", rat: "Beschlüsse & Regeln", bauten: "Bauten & Orte", wissen: "Wissen & Aberglaube",
    wirtschaft: "Wirtschaft", volk: "Bevölkerung", seelen: "Seelen & Stimmung", besonderes: "Besonderes",
  },

  travelItem: (name, job, returned) => `${name} (${job}) ${returned ? "ist zurückgekehrt" : "ist fortgezogen"}`,
  more: (k) => ` und ${k} weitere`,
  inhabitants: (n, delta) => `Einwohner: ${n} (${delta})`,
  births: (n, names) => `${n === 1 ? "Geboren" : `${n} Geburten`}: ${names}`,
  came: (list, more) => `Zugezogen: ${list}${more ? " …" : ""}`,
  cameShort: (n, first) => (n === 1 ? `${first} zog zu` : `${n} Neue zogen zu`),
  diedEntry: (name, age, cause) => `${name} (${age} J., ${cause})`,
  died: (list) => `Gestorben: ${list}`,
  left: (list) => `Fortgegangen: ${list}`,
  leftEntry: (name, cause) => `${name} (${cause})`,
  leftShort: (n, first) => (n === 1 ? `${first} verließ das Dorf` : `${n} verließen das Dorf`),
  weddings: (n) => (n === 1 ? "Eine Hochzeit" : `${n} Hochzeiten`),

  newJob: (first, job, holders) => `${first ? "Neuer Beruf im Dorf" : "Wieder besetzt"}: **${job}** – ${holders}${first ? " (zum ersten Mal überhaupt)" : ""}`,
  newJobShort: (first, job, holders) => `${first ? "erstmals" : "wieder"} ${job} im Dorf (${holders})`,
  noMore: (job, last) => `Kein ${job} mehr im Dorf (zuletzt ${last})`,
  noMoreShort: (job) => `das Dorf hat keinen ${job} mehr`,
  newInOffice: (name, job, prev) => `Neu im Amt: ${name} ist ${job} (vorher ${prev})`,
  newInOfficeShort: (name, job) => `${name} ist neu ${job}`,
  jobChanges: (list, more) => `Berufswechsel: ${list}${more ? " …" : ""}`,
  jobGrown: (list, more) => `Ins Berufsleben gestartet: ${list}${more ? " …" : ""}`,
  retired: (names) => `Aufs Altenteil: ${names}`,
  apprStarted: (list) => `Neue Lehre begonnen: ${list}`,
  apprStartedShort: (n) => `${n === 1 ? "eine neue Lehre" : `${n} neue Lehren`} begann${n === 1 ? "" : "en"}`,
  apprDone: (list) => `Lehre abgeschlossen: ${list}`,
  master: (name, title, prev) => `Meistertitel: ${name} ist jetzt ${title}${prev !== undefined ? ` (vorher ${prev})` : ""}`,
  masterShort: (name, title) => `${name} wurde ${title}`,
  newChronicler: (name) => `Neuer Chronist der Dorfzeitung: ${name}`,
  speakers: (list) => `Wortführer im Dorfrat: ${list}`,

  councilItem: (day, title, verdict, yes, no) => `Tag ${day}: „${title}“ – **${verdict}** (${yes}:${no})`,
  councilShort: (title) => `der Dorfrat stimmte zu: „${title}“`,
  tax: (a, b) => `Abgabe an die Gemeinschaftskasse: ${a} % → **${b} %**`,
  strangers: (allowed) => (allowed ? "Regel: Fremde dürfen wieder ins Dorf." : "Regel: **Fremde werden abgewiesen.**"),
  strangersShort: (allowed) => (allowed ? "Fremde sind wieder willkommen" : "Fremde werden nun abgewiesen"),
  poorRelief: (on) => (on ? "Regel: **Armenhilfe** aus der Gemeinschaftskasse eingeführt." : "Regel: Armenhilfe abgeschafft."),
  poorReliefShort: (on) => (on ? "es gibt jetzt Armenhilfe" : "die Armenhilfe wurde abgeschafft"),
  refuseTax: (on) => (on ? "Regel: Das Dorf **verweigert dem Landesherrn die Steuer**." : "Regel: Das Dorf zahlt dem Landesherrn wieder Steuern."),
  conscienceFreedom: (on) => (on ? "Regel: **Gewissensfreiheit** beschlossen." : "Regel: Gewissensfreiheit aufgehoben."),
  conscienceFreedomShort: (on) => (on ? "die Gewissensfreiheit wurde beschlossen" : "die Gewissensfreiheit wurde aufgehoben"),
  ration: (level) => (level > 0 ? `Essen wird **rationiert** (Stufe ${level}).` : "Die Rationierung ist aufgehoben."),
  court: (court, ban, fights, thefts, caught, recon) => {
    const pl = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    return `Dorfgericht: ${pl(court, "Verfahren", "Verfahren")}${ban ? `, ${pl(ban, "Verbannung", "Verbannungen")}` : ""}; ${pl(fights, "Handgreiflichkeit", "Handgreiflichkeiten")}, ${pl(thefts, "Diebstahl", "Diebstähle")} (${caught} aufgeklärt), ${pl(recon, "Versöhnung", "Versöhnungen")}`;
  },

  built: (name, kind) => `Neu gebaut: **${name}**${kind !== undefined ? ` (${kind})` : ""}`,
  builtShort: (name) => `${name} wurde gebaut`,
  vanished: (name) => `Verschwunden: ${name}`,
  projectStarted: (p) => `Gemeinschaftsbau begonnen: ${p}`,
  projectStartedShort: (p) => `der Bau ${p} begann`,
  projectDone: (p) => `Gemeinschaftsbau fertig: **${p}**`,
  projectDoneShort: (p) => `${p} ist fertig`,
  pitOpen: "Die Erzgrube ist geöffnet.",
  discovered: (name, kind, by) => `Entdeckt: **${name}** (${kind})${by ? `, gefunden von ${by}` : ""}`,
  discoveredShort: (name, by) => `${by ?? "jemand"} entdeckte ${name}`,
  cleared: (name) => `Gerodet und urbar gemacht: ${name}`,
  clearedShort: (name) => `${name} wurde gerodet`,
  fields: (a, b) => `Ackerfläche: ${a} → ${b} Felder`,
  known: (a, b) => `Erkundetes Land: ${a} % → ${b} %`,
  houseWorkLine: (list) => `An den Häusern: ${list}`,
  houseWorkEntry: (n, what) => `${n} ${what}`,

  lawNew: (t) => `Neu erkannt (wahr): **${t}**`,
  lawNewShort: (t) => `man weiß jetzt: ${t}`,
  lawLost: (t) => `Vergessen: ${t} – niemand ist mehr überzeugt`,
  hypNew: (t, truth) => `Neue Lehre der Sterndeuterin: „${t}“ (${truth ? "stimmt tatsächlich" : "stimmt nicht"})`,
  superstitionSpread: (t, n) => `Aberglaube breitet sich aus: „${t}“ (${n} überzeugt)`,
  superstitionSpreadShort: (t) => `neuer Aberglaube: ${t}`,
  superstitionGone: (t, a, b) => `Aberglaube aufgegeben: „${t}“ (${a} → ${b})`,
  superstitionGoneShort: (t) => `man glaubt nicht mehr, ${t}`,
  experiments: (n) => `${n} Versuch${n > 1 ? "e" : ""} vor Zeugen`,
  camps: (sk, dSk, hu, dHu) => `Lager: ${sk} Skeptiker (${dSk}), ${hu} Hüter des alten Wissens (${dHu})`,

  treasury: (t, dt, w, dw) => `Gemeinschaftskasse: ${t} Taler (${dt}); Taler der Leute: ${w} (${dw})`,
  stores: (food, d, days) => `Vorräte: ${food} (${d}), reichen etwa ${days} Tage`,
  smithy: (tools, spears, repairs, avg, dAvg, hardened) =>
    `Schmiede: ${tools} neue Werkzeuge, ${spears} Spieße, ${repairs} Reparaturen; Werkzeuggüte im Schnitt ${avg} % (${dAvg})${hardened ? "; **erstmals gehärteter Stahl**" : ""}`,
  smithyGoods: (list) => `Lager der Schmiede: ${list}`,
  smithyGoodEntry: (good, n, d) => `${good} ${n} (${d})`,
  grainBought: (n) => `${n}× Korn von auswärts gekauft`,
  festivals: (n) => `${n} Dorffest${n > 1 ? "e" : ""} gefeiert`,

  travelling: (list) => `Unterwegs: ${list}`,
  scaleItem: (b0, b1, dir) =>
    `Seelenwaage: ${b0} → **${b1}** – die Waage ${dir === "light" ? "neigt sich zum Licht" : dir === "shadow" ? "neigt sich zum Schatten" : "bleibt beinahe ruhig"}`,
  scaleShort: (dir) => `die Seelenwaage ${dir === "light" ? "neigt sich zum Licht" : dir === "shadow" ? "neigt sich zum Schatten" : "bleibt beinahe ruhig"}`,
  scaleCounts: (l, dl, m, s, ds) => `Licht ${l} (${dl}), Mitte ${m}, Schatten ${s} (${ds})`,
  moodLine: (mood, m, d, tension, feuds) => `Stimmung: ${mood} (${m}, ${d}); Spannung im Dorf ${tension}; offene Fehden ${feuds}`,

  title: (q, year) => `Bericht zur Jahreszeit: ${["Frühling", "Sommer", "Herbst", "Winter"][q]}, Jahr ${year}`,
  introQuarter: (q, year, partial, fromDay, pop, delta) => `Am Ende des ${["Frühlings", "Sommers", "Herbstes", "Winters"][q]} im Jahr ${year}${partial ? ` (berichtet ab Tag ${fromDay})` : ""} zählte das Dorf ${pop} Menschen (${delta}).`,
  introNew: (list) => `Neu in dieser Jahreszeit: ${list}.`,
  introNoNew: "Große Neuerungen gab es in dieser Jahreszeit nicht.",
  introCrises: (list) => `Schwere Stunden: ${list}.`,
  introStores: (days, mood) => `Die Vorräte reichen für etwa ${days} Tage, die Stimmung ist ${mood}.`,
  dateLabel: (y0, d0, y1, d1) => (y0 === y1 ? `Jahr ${y0}, Tag ${d0}–${d1}` : `Jahr ${y0} Tag ${d0} – Jahr ${y1} Tag ${d1}`),
  factLabels: { inhabitants: "Einwohner", birthsDeaths: "Geburten / Todesfälle", movers: "Zuzüge / Wegzüge", stores: "Vorräte", treasury: "Gemeinschaftskasse", mood: "Stimmung", scales: "Seelenwaage", jobs: "Berufe" },
  factInhabitants: (pop, delta) => `${pop} (${delta})`,
  factStores: (food, days) => `${food} (≈ ${days} Tage)`,
  factTreasury: (n) => `${n} Taler`,

  rbTitle: (year) => `Rückblick: das Dorf im Jahr ${year}`,
  rbDateLabel: (year, day) => `Stand: Jahr ${year}, Tag ${day}`,
  rbIntro: (day, year, pop, jobs, built) =>
    `Dies ist der erste Bericht und darum ein Rückblick: Er hält fest, was es im Dorf zum ${day}. Tag des ${year}. Jahres gibt. ` +
    `${pop} Menschen leben hier, ${jobs} Berufe werden ausgeübt, ${built} Gemeinschaftsbauten stehen. Ab jetzt folgt in jeder Jahreszeit ein Bericht über die Neuerungen.`,
  rbJobs: (list, children) => `Berufe: ${list}; dazu ${children} Kinder`,
  rbOffices: (list) => `Ämter und besondere Rollen: ${list}`,
  rbRolesOrigin: "Woher die Rollen kommen: Nachtwächter, Heilerin, Jäger und Weber stehen als Berufe in der Simulation bereit – besetzt haben sie die Bewohner selbst, wenn das Dorf sie brauchte (Lehre beim Meister). Köhler und Bergleute kamen mit der Schmiede-Kette, Gaukler, Philosoph, Rechenmeister und Sterndeuterin als zugezogene Sonderfiguren.",
  rbChronicler: (name) => `Chronist der Dorfzeitung „Der Dorfbote“: ${name}`,
  rbMasters: (list) => `Meistertitel: ${list}`,
  rbAppr: (list) => `In der Lehre: ${list}`,
  rbPriest: (name) => `Den Vorsitz im Dorfgericht führt Pfarrer ${name}. Ein Bürgermeister, Schultheiß oder Ortsvorsteher existiert in der Simulation **nicht** – der Dorfrat ist die Versammlung aller Erwachsenen.`,
  rbRules: (tax, strangers, poor, refuse, conscience, ration) =>
    `Abgabe an die Gemeinschaftskasse: ${tax} %; Fremde ${strangers ? "willkommen" : "werden abgewiesen"}; Armenhilfe ${poor ? "ja" : "nein"}; Steuerverweigerung ${refuse ? "ja" : "nein"}; Gewissensfreiheit ${conscience ? "ja" : "nein"}; Rationierung ${ration > 0 ? `Stufe ${ration}` : "keine"}`,
  rbCouncil: (year, day, title, verdict, yes, no) => `J${year} T${day}: „${title}“ – ${verdict} (${yes}:${no})`,
  rbSoFar: (councils, courts, banished, recon) => `Bisher: ${councils} Ratssitzungen, ${courts} Gerichtsverfahren, ${banished} Verbannungen, ${recon} Versöhnungen`,
  rbBuildings: (list, houses) => `Gebäude: ${list}; dazu ${houses} Wohnhäuser`,
  rbProjectsBuilt: (list) => `Gemeinschaftsbauten: ${list}`,
  rbProjectsUnder: (list) => `Im Bau: ${list}`,
  rbPlaces: (list) => `Entdeckte Orte: ${list}`,
  rbPlaceEntry: (name, kind, cleared) => `${name} (${kind}${cleared ? ", gerodet" : ""})`,
  rbExplored: (p, fields) => `Erkundet: ${p} % des Landes; ${fields} Felder`,
  rbHouseWork: (list) => `Bisher an den Häusern: ${list}`,
  rbLaws: (list) => `Bekanntes Wissen (wahr): ${list}`,
  rbSuperstition: (list) => `Verbreiteter Aberglaube: ${list}`,
  rbSuperEntry: (t, n) => `${t} (${n})`,
  rbStargazer: (list) => `Von der Sterndeuterin aufgebracht: ${list}`,
  rbStargazerEntry: (t, truth) => `${t}${truth ? " (stimmt)" : ""}`,
  rbCamps: (sk, hu) => `Lager: ${sk} Skeptiker, ${hu} Hüter des alten Wissens`,
  rbTreasury: (t, w, food, days) => `Gemeinschaftskasse ${t} Taler; Taler der Leute ${w}; Vorräte ${food} (≈ ${days} Tage)`,
  rbSmithy: (goods, tool, hardened) => `Schmiede: ${goods}; Werkzeuggüte ${tool} %${hardened ? ", gehärteter Stahl bekannt" : ""}`,
  rbPopulation: (n, births, deaths, arrived, departed) => `${n} Einwohner; bisher ${births} Geburten, ${deaths} Todesfälle; ${arrived} Zugezogene, ${departed} Fortgezogene`,
  rbDivine: (list) => `Göttliche Sicht: ${list} sind in Wahrheit Engel und Dämon in Verkleidung; die Seelenwaage misst, wem das Dorf zuneigt.`,
  rbScales: (b, l, m, s) => `Seelenwaage ${b} (Licht ${l}, Mitte ${m}, Schatten ${s})`,
  rbMood: (mood, m, tension, feuds) => `Stimmung ${mood} (${m}); Spannung ${tension}; offene Fehden ${feuds}`,

  realList: "Pfarrer (leitet auch das Dorfgericht), Lehrer, Nachtwächter, Heilerin, Jäger, Weber, Köhler, Bergmann, Schmied, Müller, Bäcker, Wirt, Händler, Bauer, Holzfäller, Gelehrte, Altenteiler, Chronist (schreibt die Dorfzeitung „Der Dorfbote“), " +
    "Meistertitel (Großbauer, Schmiedemeister …), Lehre/Lehrling/Geselle, Gaukler, Philosoph, Rechenmeister, Sterndeuterin, Pilger, Wanderhändler, " +
    "Dorfrat (Versammlung aller Erwachsenen, stimmt über Anträge ab), Dorfgericht (Sühne, Pranger, Verbannung), Fehden, Gemeinschaftskasse mit Abgabe, Armenhilfe, Almosen und Spenden, Fremde aufnehmen oder abweisen, " +
    "Feste (Frühlingsfest, Sommerfest, Erntedank, Kirchweih, Lichterfest, Hochzeiten, Richtfest), Gottesdienst und Predigt, Wallfahrt zur Bergkapelle, " +
    "Brunnen, Kornspeicher, Brücke, Palisade, Kirche, Schule, Gasthaus, Markt, Mühle, Bäckerei, Schmiede, Friedhof, Köhlerei/Meiler, Erzgrube, Schmelzofen, Rodung neuer Felder, Rationierung, Kornkauf, Händlerzüge, Grundherr mit Steuereintreiber, " +
    "Versuche vor Zeugen, Aberglaube und Kräuterwissen, Amulette, Sterndeutung, Wetterprognosen",
  realStems: ["pfarrer", "priester", "lehrer", "nachtwäch", "nachtwache", "heiler", "jäger", "weber", "köhler", "bergm", "schmied", "müller", "bäcker", "wirt", "händler", "bauer", "bäuerin", "holzfäll", "gelehrt",
    "altenteil", "chronist", "dorfbote", "zeitung", "meister", "lehrling", "lehre", "geselle", "gaukler", "philosoph", "rechenmeister", "sterndeut", "pilger", "dorfrat", "rat der", "ratsversammlung", "dorfversammlung", "versammlung",
    "dorfgericht", "gericht", "richter", "sühne", "pranger", "verbann", "fehde", "gemeinschaftskasse", "dorfkasse", "kasse", "abgabe", "steuer", "armenhilfe", "almosen", "spende", "fremde", "fest", "hochzeit", "richtfest",
    "gottesdienst", "predigt", "wallfahrt", "kapelle", "brunnen", "kornspeicher", "speicher", "brücke", "palisade", "kirche", "schule", "gasthaus", "krug", "markt", "mühle", "bäckerei", "friedhof", "meiler", "erzgrube",
    "rennofen", "seelenwaage", "handgreif", "prügel", "händlerzug", "handelszug", "grundherr", "landesherr", "rodung", "ration", "kornkauf", "händlerzug", "versuch", "aberglaube", "amulett", "kräuter", "prognose"],
  realExact: ["gemeinde", "obrigkeit", "dorf", "waage", "herr", "herren", "ordnung", "regeln", "recht", "pflicht", "arbeit", "last", "lasten", "geld", "taler"],
  watch: [
    ["Bürgermeister", "bürgermeister"], ["Schultheiß", "schulthei(ß|ss)"], ["Vorsteher (Orts-/Dorfvorsteher)", "(orts|dorf|gemeinde)?vorsteher"], ["Ältestenrat", "ältestenrat|rat der ältesten"],
    ["Gemeinderat", "gemeinderat"], ["Zunft / Gilde", "zunft|zünfte|gilde"], ["Bürgerwehr", "bürgerwehr|dorfwache"], ["Zins", "zins"], ["Zoll", "zoll(?!stock)"], ["Zehnt", "zehnt"], ["Markttag", "markttag"],
    ["Hebamme", "hebamme"], ["Bader", "bader(?!e)"], ["Apotheke", "apothek"], ["Bibliothek", "bibliothek"], ["Kloster", "kloster|klöster"], ["Spital / Armenhaus", "spital|armenhaus"], ["Brauerei", "brauerei"],
    ["Schreiber", "schreiber"], ["Schöffe", "schöffe"], ["Kerker", "kerker"], ["Frondienst", "fron(dienst|arbeit)?\\b"], ["Dorfordnung", "dorfordnung"], ["Allmende", "allmende"],
    ["Meisterbrief", "meisterbrief"], ["Arbeitspflicht", "arbeitspflicht|pflichtarbeit|zur arbeit verpflicht"],
  ].map(([term, re]) => ({ term: term!, re: re! })),
  instRe: /(?<![a-zäöüß])(rat\b|räte|ordnung|gesetz|pflicht|amt\b|ämter|brauch|versammlung|wahl|wählen|zins|zehnt|zoll|bürgermeister|vorsteher|ältest|zunft|gilde|obrigkeit|gemeinde|regel|vorschrift|eid|recht auf)/i,
  gerede: {
    system: "Du hilfst dem Spielleiter einer Dorfsimulation (ein Dorf im Mittelalter). Die Gespräche der Dorfbewohner schreibt ein Sprachmodell, und dabei erfinden die Bewohner oft Ämter, Gremien, Abgaben, Regeln oder Bräuche, die es in der Simulation gar nicht gibt (zum Beispiel einen Bürgermeister, einen Ältestenrat, eine Zunft, einen Zins oder eine Arbeitspflicht). Genau diese Erfindungen sollst du finden. Antworte nur mit JSON, auf Deutsch.",
    user: (real, shown, all, sample, extra) =>
      `Diese Dinge GIBT ES in der Simulation, sie zählen NICHT: ${real}.\n\n` +
      `GESPRÄCHE (Auszug, ${shown} von ${all} aus diesem Zeitraum):\n${sample}\n\n` +
      `AUFGABE: Nenne bis zu 6 erfundene Ämter, Gremien, Einrichtungen, Abgaben, Regeln, Bräuche oder Ideen, von denen die Bewohner in diesen Gesprächen reden und die NICHT in der Liste oben stehen. ` +
      `Keine Personen, keine Gefühle, keine Streitereien, keinen Aberglauben. Lieber weniger, aber nur echte Erfindungen, die in den Gesprächen wörtlich vorkommen.\n` + extra,
    polish: (month, bullets) => `ZUSATZ "einleitung": Schreibe aus diesen Stichpunkten 2–4 lebendige, sachliche Sätze im Ton eines Dorfchronisten (eigene Formulierung – beginne NICHT mit „Im ${month}“ und übernimm keinen Stichpunkt wörtlich; keine weiteren Tatsachen; Zahlen und Namen genau übernehmen):\n${bullets}\n`,
    answer: (polish) => `\nAntwort als JSON: {${polish ? `"einleitung":"...",` : ""}"gerede":[{"begriff":"Name","art":"Amt|Gremium|Einrichtung|Abgabe|Regel|Brauch|Idee","was":"ein kurzer Satz: was die Leute darüber sagen","stichwort":"ein Wort genau so, wie es in den Gesprächen steht"}]}`,
    termOk: (keyword, term) => /^\p{Lu}/u.test(keyword) && !/\s\p{Ll}+en$/u.test(term), // a noun, not "Zinsen berechnen"
    cleanWas: (s) => s.replace(/,? obwohl .*$/, "").replace(/\s*\((?:nicht )?in der Liste[^)]*\)/g, ""),
  },

  tagMd: { neu: "**Neu:** ", weg: "**Weg:** ", plus: "▲ ", minus: "▼ ", info: "" },
  mdTalkTitle: "Worüber das Dorf gesprochen hat",
  mdGossipTitle: "Worüber das Dorf spricht (nur im Gerede, nicht in der Simulation)",
  mdTalkEntry: (term, art, was, n, example) =>
    `- **${term}**${art ? ` (${art})` : ""} – ${was} *(in ${n} Gespräch${n === 1 ? "" : "en"})*${example ? `\n  > ${example}` : ""}`,
  mdStatus: { pending: "*Die Auswertung der Gespräche läuft noch …*", off: "*Ohne KI keine Auswertung der Gespräche – nur die Stichwortzählung unten.*", none: "*Keine oder zu wenige Gesprächsprotokolle aus diesem Zeitraum.*", failed: "*Die KI-Auswertung ist fehlgeschlagen.*", nothing: "*Nichts Neues im Gerede.*" },
  mdKeywords: (dialogues, list) => `**Stichworte** (Gespräche mit Erwähnung, von ${dialogues}): ${list}`,
  mdFooter: (introAi, kiGossip) => `-# Erstellt aus der Simulation${introAi ? "; Einleitung und Gerede-Auswertung mit Nemotron" : kiGossip ? "; Gerede-Auswertung mit Nemotron" : ""}.`,
};

const plural = (n: number, one: string, few: string, many: string) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);

const pl: typeof en = {
  months: ["Wiosnik", "Wielkanocnik", "Majowiec", "Ugornik", "Sianiec", "Żniwiec", "Rozstajec", "Żółtnik", "Mgielnik", "Godowiec", "Mroźnik", "Śnieżnik"],
  someone: "ktoś",
  and: " i ",
  masterFallback: "mistrz",
  projects: { brunnen: "nowa studnia", kornspeicher: "spichlerz", bruecke: "nowy most", palisade: "palisada na skraju lasu" },
  placeKinds: { timber: "gaj", spring: "źródło", scenic: "urocze miejsce", ruins: "ruina", fertile: "żyzna ziemia", berries: "jagodowisko", mushrooms: "grzybowisko", hunting: "łowisko", fishing: "łowisko rybne", clay: "złoże gliny", stone: "kamieniołom", ore: "złoże rudy" },
  placeKindFallback: "miejsce",
  houseWork: { anbau: "przybudówki", streichen: "malowania", reparieren: "naprawy", hof: "ulepszenia podwórza", zeichen: "szyldy cechowe", blumen: "skrzynki z kwiatami", stockwerk: "drugie piętra", dach: "nowe dachy z dachówki" },
  goods: { holzkohle: "węgiel drzewny", erz: "ruda", eisen: "żelazo", werkzeug: "narzędzia", naegel: "gwoździe", spiesse: "włócznie" },
  moods: ["wesoły", "spokojny", "mieszany", "przygaszony", "posępny"],

  councilRe: /^Rada wiejska: „(.+?)” – (przyjęto|odrzucono) stosunkiem (\d+):(\d+)\./,
  councilPassed: (verdict: string): boolean => verdict === "przyjęto",
  campsRe: /Głównie za: ([^,]+), przeciw: ([^.]+)\.|Prowadzi: ([^.]+)\./,
  experimentRe: /pokazać, czy|doświadczeni|eksperyment/i,
  crisisRe: /^(Nieurodzaj|Pożar|Wilki w lesie|Zaraza|Powódź|Wilk zaatakował)|wygnan/,
  routineRe: /^(Pełny dom|Niedzielna msza|Rada wiejska:|Sąd wiejski, przewodniczy|Wieść się rozchodzi|Wieść się rozeszła)|tych dni|szuka rady w kościele|topi swoje smutki w karczmie|już we wsi|bada okolicę|zostali dobrymi przyjaciółmi|wydaje się przygnębion/,
  bigRe: /pożar|płon|wilk|zaraz|powódź|nieurodzaj|wygnan|wieńc|nowy ksiądz|nowego proboszcza|poborc|zagin|znalezion|znalazł|karawan|kaznodziej|pielgrzym|astrolog|żongler|filozof|rachunk|pierwsz|mistrz|czeladnik|uczeń|założon|most|studni|spichlerz|palisad|karczunk|kopaln|węglow|wypadek|kradzież|skradzion|bójk|zabit|istot|ołtarz|cud|północ|kolegium|zabójc|gildi|straż|epok|miejsk|burmistrz|uczon|osiągnięt|nowa wiedza|przemyt|procent|komornik|wójt|zajęci|zakwaterow|przywilej|jarmark|odpust|dożynk|strzeleck|świateł|ufundowan|popada w ruinę|sklep/i,
  seasonStartRe: /^(Wiosna|Lato|Jesień|Zima) /,
  dayPrefix: (day: number) => `Dzień ${day}: `,
  dayPrefixRe: /^Dzień \d+: /,

  sectionTitles: {
    aemter: "Nowe zawody i urzędy", rat: "Uchwały i zasady", bauten: "Budowle i miejsca", wissen: "Wiedza i przesądy",
    wirtschaft: "Gospodarka", volk: "Ludność", seelen: "Dusze i nastrój", besonderes: "Godne uwagi",
  },

  travelItem: (name, job, returned) => `${name} (${job}) – ${returned ? "powrót" : "wyjazd"}`,
  more: (k) => ` i ${k} innych`,
  inhabitants: (n, delta) => `Mieszkańców: ${n} (${delta})`,
  births: (n, names) => `${plural(n, "Narodziny", `${n} narodziny`, `${n} narodzin`)}: ${names}`,
  came: (list, more) => `Przybyli: ${list}${more ? " …" : ""}`,
  cameShort: (n, first) => (n === 1 ? `${first} przeprowadził się tutaj` : `${n} nowych mieszkańców przeprowadziło się tutaj`),
  diedEntry: (name, age, cause) => `${name} (${age} l., ${cause})`,
  died: (list) => `Zmarli: ${list}`,
  left: (list) => `Odeszli: ${list}`,
  leftEntry: (name, cause) => `${name} (${cause})`,
  leftShort: (n, first) => (n === 1 ? `${first} opuścił wieś` : `${n} osób opuściło wieś`),
  weddings: (n) => (n === 1 ? "Jedno wesele" : `${n} wesel`),

  newJob: (first, job, holders) => `${first ? "Nowy zawód we wsi" : "Obsadzono ponownie"}: **${job}** – ${holders}${first ? " (po raz pierwszy w ogóle)" : ""}`,
  newJobShort: (first, job, holders) => `${first ? "po raz pierwszy" : "znów"} ${job} we wsi (${holders})`,
  noMore: (job, last) => `Brak zawodu we wsi: ${job} (ostatni: ${last})`,
  noMoreShort: (job) => `wieś nie ma już zawodu: ${job}`,
  newInOffice: (name, job, prev) => `Nowy w urzędzie: ${name} – ${job} (wcześniej: ${prev})`,
  newInOfficeShort: (name, job) => `${name} – nowy ${job}`,
  jobChanges: (list, more) => `Zmiana zawodu: ${list}${more ? " …" : ""}`,
  jobGrown: (list, more) => `Weszli w życie zawodowe: ${list}${more ? " …" : ""}`,
  retired: (names) => `Na zasłużony odpoczynek: ${names}`,
  apprStarted: (list) => `Rozpoczęto naukę: ${list}`,
  apprStartedShort: (n) => (n === 1 ? "rozpoczęła się nowa nauka" : `rozpoczęło się ${n} nauk`),
  apprDone: (list) => `Ukończono naukę: ${list}`,
  master: (name, title, prev) => `Tytuł mistrza: ${name} – teraz ${title}${prev !== undefined ? ` (wcześniej: ${prev})` : ""}`,
  masterShort: (name, title) => `${name} otrzymał tytuł: ${title}`,
  newChronicler: (name) => `Nowy kronikarz gazety wiejskiej: ${name}`,
  speakers: (list) => `Rzecznicy rady wiejskiej: ${list}`,

  councilItem: (day, title, verdict, yes, no) => `Dzień ${day}: „${title}” – **${verdict}** (${yes}:${no})`,
  councilShort: (title) => `rada wiejska zgodziła się: „${title}”`,
  tax: (a, b) => `Danina na fundusz wspólny: ${a} % → **${b} %**`,
  strangers: (allowed) => (allowed ? "Zasada: Obcy są znów mile widziani we wsi." : "Zasada: **Obcych odsyła się z wsi.**"),
  strangersShort: (allowed) => (allowed ? "obcy znów są mile widziani" : "obcych odtąd odsyła się"),
  poorRelief: (on) => (on ? "Zasada: **Pomoc ubogim** z funduszu wspólnego wprowadzona." : "Zasada: Pomoc ubogim zniesiona."),
  poorReliefShort: (on) => (on ? "jest teraz pomoc ubogim" : "pomoc ubogim została zniesiona"),
  refuseTax: (on) => (on ? "Zasada: Wieś **odmawia panu podatku**." : "Zasada: Wieś znów płaci panu podatki."),
  conscienceFreedom: (on) => (on ? "Zasada: **Wolność sumienia** ogłoszona." : "Zasada: Wolność sumienia zniesiona."),
  conscienceFreedomShort: (on) => (on ? "ogłoszono wolność sumienia" : "zniesiono wolność sumienia"),
  ration: (level) => (level > 0 ? `Jedzenie jest **racjonowane** (poziom ${level}).` : "Racjonowanie zniesione."),
  court: (court, ban, fights, thefts, caught, recon) =>
    `Sąd wiejski: ${plural(court, "sprawa", "sprawy", "spraw")}${ban ? `, ${plural(ban, "wygnanie", "wygnania", "wygnań")}` : ""}; ${plural(fights, "bójka", "bójki", "bójek")}, ${plural(thefts, "kradzież", "kradzieże", "kradzieży")} (wyjaśnione: ${caught}), ${plural(recon, "pojednanie", "pojednania", "pojednań")}`,

  built: (name, kind) => `Nowo zbudowane: **${name}**${kind !== undefined ? ` (${kind})` : ""}`,
  builtShort: (name) => `zbudowano: ${name}`,
  vanished: (name) => `Zniknęło: ${name}`,
  projectStarted: (p) => `Rozpoczęto wspólną budowę: ${p}`,
  projectStartedShort: (p) => `rozpoczęto: ${p}`,
  projectDone: (p) => `Ukończono wspólną budowę: **${p}**`,
  projectDoneShort: (p) => `ukończono: ${p}`,
  pitOpen: "Kopalnia rudy jest otwarta.",
  discovered: (name, kind, by) => `Odkryto: **${name}** (${kind})${by ? `, odkryte przez ${by}` : ""}`,
  discoveredShort: (name, by) => `${by ?? "ktoś"} odkrył ${name}`,
  cleared: (name) => `Wykarczowano i zagospodarowano: ${name}`,
  clearedShort: (name) => `wykarczowano: ${name}`,
  fields: (a, b) => `Pole orne: ${a} → ${b} pól`,
  known: (a, b) => `Zbadana ziemia: ${a} % → ${b} %`,
  houseWorkLine: (list) => `Przy domach: ${list}`,
  houseWorkEntry: (n, what) => `${n} ${what}`,

  lawNew: (t) => `Nowo uznane (prawdziwe): **${t}**`,
  lawNewShort: (t) => `wiadomo teraz, że ${t}`,
  lawLost: (t) => `Zapomniane: ${t} – nikt już w to nie wierzy`,
  hypNew: (t, truth) => `Nowa nauka astrologa: „${t}” (${truth ? "rzeczywiście prawda" : "nieprawda"})`,
  superstitionSpread: (t, n) => `Przesąd się szerzy: „${t}” (${n} przekonanych)`,
  superstitionSpreadShort: (t) => `nowy przesąd: ${t}`,
  superstitionGone: (t, a, b) => `Przesąd porzucony: „${t}” (${a} → ${b})`,
  superstitionGoneShort: (t) => `ludzie już nie wierzą: ${t}`,
  experiments: (n) => `${plural(n, `${n} doświadczenie`, `${n} doświadczenia`, `${n} doświadczeń`)} przed świadkami`,
  camps: (sk, dSk, hu, dHu) => `Obozy: sceptycy – ${sk} (${dSk}), strażnicy dawnej wiedzy – ${hu} (${dHu})`,

  treasury: (t, dt, w, dw) => `Fundusz wspólny: ${t} ${plural(t, "moneta", "monety", "monet")} (${dt}); monety u ludzi: ${w} (${dw})`,
  stores: (food, d, days) => `Zapasy: ${food} (${d}), wystarczy na około ${days} ${plural(days, "dzień", "dni", "dni")}`,
  smithy: (tools, spears, repairs, avg, dAvg, hardened) =>
    `Kuźnia: nowe narzędzia ${tools}, włócznie ${spears}, naprawy ${repairs}; średnia jakość narzędzi ${avg} % (${dAvg})${hardened ? "; **po raz pierwszy hartowana stal**" : ""}`,
  smithyGoods: (list) => `Zapas kuźni: ${list}`,
  smithyGoodEntry: (good, n, d) => `${good} ${n} (${d})`,
  grainBought: (n) => `Zboże kupione z zewnątrz ${n}×`,
  festivals: (n) => `Świętowano ${n} ${plural(n, "wiejskie święto", "wiejskie święta", "wiejskich świąt")}`,

  travelling: (list) => `W drodze: ${list}`,
  scaleItem: (b0, b1, dir) =>
    `Waga dusz: ${b0} → **${b1}** – szala ${dir === "light" ? "przechyla się ku światłu" : dir === "shadow" ? "przechyla się ku cieniowi" : "stoi prawie w bezruchu"}`,
  scaleShort: (dir) => `szala dusz ${dir === "light" ? "przechyla się ku światłu" : dir === "shadow" ? "przechyla się ku cieniowi" : "stoi prawie w bezruchu"}`,
  scaleCounts: (l, dl, m, s, ds) => `Światło ${l} (${dl}), środek ${m}, cień ${s} (${ds})`,
  moodLine: (mood, m, d, tension, feuds) => `Nastrój: ${mood} (${m}, ${d}); napięcie we wsi ${tension}; otwarte waśnie ${feuds}`,

  title: (q, year) => `Raport kwartalny: ${["wiosna", "lato", "jesień", "zima"][q]}, rok ${year}`,
  introQuarter: (q, year, partial, fromDay, pop, delta) => `Na koniec ${["wiosny", "lata", "jesieni", "zimy"][q]} roku ${year}${partial ? ` (raport od dnia ${fromDay})` : ""} wieś liczyła ${pop} ${plural(pop, "osobę", "osoby", "osób")} (${delta}).`,
  introNew: (list) => `Nowości w tym kwartale: ${list}.`,
  introNoNew: "W tym kwartale nie było wielkich nowości.",
  introCrises: (list) => `Ciężkie chwile: ${list}.`,
  introStores: (days, mood) => `Zapasy wystarczą na około ${days} ${plural(days, "dzień", "dni", "dni")}, nastrój jest ${mood}.`,
  dateLabel: (y0, d0, y1, d1) => (y0 === y1 ? `Rok ${y0}, dzień ${d0}–${d1}` : `Rok ${y0} dzień ${d0} – rok ${y1} dzień ${d1}`),
  factLabels: { inhabitants: "Mieszkańcy", birthsDeaths: "Narodziny / zgony", movers: "Przybycia / wyjazdy", stores: "Zapasy", treasury: "Fundusz wspólny", mood: "Nastrój", scales: "Waga dusz", jobs: "Zawody" },
  factInhabitants: (pop, delta) => `${pop} (${delta})`,
  factStores: (food, days) => `${food} (≈ ${days} ${plural(days, "dzień", "dni", "dni")})`,
  factTreasury: (n) => `${n} ${plural(n, "moneta", "monety", "monet")}`,

  rbTitle: (year) => `Wspomnienie: wieś w roku ${year}`,
  rbDateLabel: (year, day) => `Stan na: rok ${year}, dzień ${day}`,
  rbIntro: (day, year, pop, jobs, built) =>
    `To pierwszy raport, a więc wspomnienie: zapisuje, co jest we wsi w dniu ${day} roku ${year}. ` +
    `Mieszkańców: ${pop}. Zawodów wykonuje się: ${jobs}. Wspólnych budowli stoi: ${built}. Od teraz w każdym kwartale ukaże się raport o nowościach.`,
  rbJobs: (list, children) => `Zawody: ${list}; oprócz tego dzieci: ${children}`,
  rbOffices: (list) => `Urzędy i szczególne role: ${list}`,
  rbRolesOrigin: "Skąd biorą się role: stróż nocny, uzdrowiciel, myśliwy i tkacz są gotowi jako zawody w symulacji – obsadzili je sami mieszkańcy, gdy wieś ich potrzebowała (nauka u mistrza). Węglarze i górnicy przyszli z łańcucha kuźni; żongler, filozof, mistrz rachunków i astrolog przybyli jako osoby szczególne i się osiedlili.",
  rbChronicler: (name) => `Kronikarz gazety wiejskiej: ${name}`,
  rbMasters: (list) => `Tytuły mistrzów: ${list}`,
  rbAppr: (list) => `W nauce: ${list}`,
  rbPriest: (name) => `Sąd wiejski przewodniczy ksiądz ${name}. Wójt, starosta ani sołtys **nie** istnieje w symulacji – rada wiejska to zgromadzenie wszystkich dorosłych.`,
  rbRules: (tax, strangers, poor, refuse, conscience, ration) =>
    `Danina na fundusz wspólny: ${tax} %; obcy ${strangers ? "mile widziani" : "są odsyłani"}; pomoc ubogim ${poor ? "tak" : "nie"}; odmowa podatku ${refuse ? "tak" : "nie"}; wolność sumienia ${conscience ? "tak" : "nie"}; racjonowanie ${ration > 0 ? `poziom ${ration}` : "brak"}`,
  rbCouncil: (year, day, title, verdict, yes, no) => `R${year} D${day}: „${title}” – ${verdict} (${yes}:${no})`,
  rbSoFar: (councils, courts, banished, recon) =>
    `Dotąd: ${councils} ${plural(councils, "posiedzenie rady", "posiedzenia rady", "posiedzeń rady")}, ${courts} ${plural(courts, "sprawa sądowa", "sprawy sądowe", "spraw sądowych")}, ${banished} ${plural(banished, "wygnanie", "wygnania", "wygnań")}, ${recon} ${plural(recon, "pojednanie", "pojednania", "pojednań")}`,
  rbBuildings: (list, houses) => `Budynki: ${list}; oprócz tego domy mieszkalne: ${houses}`,
  rbProjectsBuilt: (list) => `Wspólne budowle: ${list}`,
  rbProjectsUnder: (list) => `W budowie: ${list}`,
  rbPlaces: (list) => `Odkryte miejsca: ${list}`,
  rbPlaceEntry: (name, kind, cleared) => `${name} (${kind}${cleared ? ", wykarczowane" : ""})`,
  rbExplored: (p, fields) => `Zbadano: ${p} % ziemi; pól: ${fields}`,
  rbHouseWork: (list) => `Dotąd przy domach: ${list}`,
  rbLaws: (list) => `Znana wiedza (prawdziwa): ${list}`,
  rbSuperstition: (list) => `Rozpowszechniony przesąd: ${list}`,
  rbSuperEntry: (t, n) => `${t} (${n})`,
  rbStargazer: (list) => `Głoszone przez astrologa: ${list}`,
  rbStargazerEntry: (t, truth) => `${t}${truth ? " (prawda)" : ""}`,
  rbCamps: (sk, hu) => `Obozy: sceptycy – ${sk}, strażnicy dawnej wiedzy – ${hu}`,
  rbTreasury: (t, w, food, days) => `Fundusz wspólny ${t} monet; monety u ludzi ${w}; zapasy ${food} (≈ ${days} dni)`,
  rbSmithy: (goods, tool, hardened) => `Kuźnia: ${goods}; jakość narzędzi ${tool} %${hardened ? ", znana stal hartowana" : ""}`,
  rbPopulation: (n, births, deaths, arrived, departed) => `${n} mieszkańców; dotąd narodzin: ${births}, zgonów: ${deaths}; przybyło: ${arrived}, odeszło: ${departed}`,
  rbDivine: (list) => `Spojrzenie boskie: ${list} to w istocie anioł i demon przebrani; waga dusz mierzy, ku której stronie skłania się wieś.`,
  rbScales: (b, l, m, s) => `Waga dusz ${b} (światło ${l}, środek ${m}, cień ${s})`,
  rbMood: (mood, m, tension, feuds) => `Nastrój ${mood} (${m}); napięcie ${tension}; otwarte waśnie ${feuds}`,

  realList: "ksiądz (przewodniczy też sądowi wiejskiemu), nauczyciel, stróż nocny, uzdrowiciel, myśliwy, tkacz, węglarz, górnik, kowal, młynarz, piekarz, karczmarz, handlarz, rolnik, drwal, uczeni, emeryci, kronikarz (pisze gazetę wiejską), " +
    "tytuły mistrzowskie (mistrz rolnik, mistrz kowal …), nauka/uczeń/czeladnik, żongler, filozof, mistrz rachunków, astrolog, pielgrzym, wędrowny kupiec, " +
    "rada wiejska (zgromadzenie wszystkich dorosłych, głosuje nad wnioskami), sąd wiejski (pokuta, pręgierz, wygnanie), waśnie, fundusz wspólny z daniną, pomoc ubogim, jałmużna i datki, przyjmowanie lub odsyłanie obcych, " +
    "święta (wiosenne, letnie, dziękczynienie za żniwa, odpust, święto świateł, śluby, wieńczenie budowy), nabożeństwo i kazanie, pielgrzymka do kaplicy na górze, " +
    "studnia, spichlerz, most, palisada, kościół, szkoła, karczma, targ, młyn, piekarnia, kuźnia, cmentarz, węglarstwo/stóg węglowy, kopalnia rudy, piec hutniczy, karczunek nowych pól, racjonowanie, zakup zboża, karawany kupieckie, pan dworu z poborcą podatkowym, " +
    "doświadczenia przed świadkami, przesądy i zielarstwo, amulety, obserwacja gwiazd, prognozy pogody",
  realStems: ["ksiądz", "proboszcz", "nauczyciel", "szkoln", "stróż", "straż nocn", "uzdrowic", "myśliw", "tkacz", "węglar", "węglow", "górnik", "kowal", "kuźni", "młynar", "piekarz", "piekarn", "karczmarz", "karczm", "handlarz", "rolnik", "drwal", "uczon", "emeryt", "kronikarz", "gazet", "mistrz", "czeladnik", "nauk", "żongler", "filozof", "rachunk", "astrolog", "pielgrzym", "kupiec", "kupieck", "rada wiejsk", "zgromadzeni", "sąd", "sądow", "pokut", "pręgierz", "wygnan", "waśń", "waśni", "fundusz", "danin", "podatek", "pomoc ubogim", "jałmużn", "datk", "obc", "święt", "odpust", "dziękczynien", "ślub", "wesel", "kazani", "nabożeństw", "kaplic", "studn", "spichlerz", "most", "palisad", "kościół", "szkoł", "targ", "młyn", "cmentarz", "piec", "kopaln", "karczun", "racjonow", "zakup zboża", "karawan", "pan dworu", "poborc", "doświadcz", "przesąd", "zielarst", "amulet", "gwiazd", "prognoz"] as string[],
  realExact: ["wspólnota", "władza", "władze", "wieś", "waga", "pan", "panowie", "porządek", "zasady", "prawo", "obowiązek", "praca", "ciężar", "ciężary", "pieniądze", "monety"] as string[],
  watch: [
    { term: "Burmistrz", re: "burmistrz" }, { term: "Wójt", re: "wójt" }, { term: "Sołtys (przełożony wsi)", re: "sołtys|przełożon(y|ego) wsi" }, { term: "Rada starszych", re: "rada starszych|rady starszych|starszyzn" },
    { term: "Rada gminy", re: "rada gmin|rada miejsk" }, { term: "Cech / gildia", re: "cech|gildi" }, { term: "Straż obywatelska", re: "straż obywatelsk|milicj|straż wiejsk" },
    { term: "Procent", re: "procent|lichw" }, { term: "Cło", re: "\\bcł(o|a|em)\\b" }, { term: "Dziesięcina", re: "dziesięcin" }, { term: "Dzień targowy", re: "dzień targow" },
    { term: "Położna", re: "położn" }, { term: "Łaźnik / cyrulik", re: "łaźnik|cyrulik" }, { term: "Apteka", re: "aptek" }, { term: "Biblioteka", re: "bibliotek" },
    { term: "Klasztor", re: "klasztor" }, { term: "Szpital / przytułek", re: "szpital|przytułek" }, { term: "Browar", re: "browar" },
    { term: "Pisarz", re: "pisarz" }, { term: "Ławnik", re: "ławnik|ław[ay] przysięgł" }, { term: "Loch", re: "loch|lochu|więzieni" }, { term: "Pańszczyzna", re: "pańszczyzn" },
    { term: "Statut wiejski", re: "statut wiejsk" }, { term: "Wspólne pastwisko", re: "wspólne pastwisk|pastwisk wspólnych" },
    { term: "Dyplom mistrzowski", re: "dyplom mistrz|list mistrzowski" }, { term: "Obowiązek pracy", re: "obowiązek pracy|przymus pracy|pracy przymusow" },
  ].map(({ term, re }) => ({ term, re })) as Kw[],
  instRe: /(?<![a-ząćęłńóśźż])(rada|rady|porządek|prawo|ordynacj|statut|zwyczaj|zgromadzeni|wybór|wybier|procent|dziesięcin|cło|burmistrz|sołtys|starsz|cech|gildi|urząd|sąd|parafi|zasad|przepis|przysięg)/i,
  gerede: {
    system: "Pomagasz mistrzowi gry w symulacji wioski (wioska w średniowieczu). Rozmowy mieszkańców pisze model językowy, a w nich mieszkańcy często wymyślają urzędy, rady, daniny, zasady lub obyczaje, których w symulacji w ogóle nie ma (na przykład burmistrza, radę starszych, cech, procent albo obowiązek pracy). Dokładnie te wymysły masz znaleźć. Odpowiadaj tylko JSON, po polsku.",
    user: (real, shown, all, sample, extra) =>
      `Te rzeczy ISTNIEJĄ w symulacji, NIE liczą się: ${real}.\n\n` +
      `ROZMOWY (fragment, ${shown} z ${all} z tego okresu):\n${sample}\n\n` +
      `ZADANIE: Wymień do 6 wymyślonych urzędów, rad, instytucji, danin, zasad, obyczajów lub idei, o których mieszkańcy mówią w tych rozmowach, a których NIE ma na liście powyżej. ` +
      `Bez osób, bez uczuć, bez kłótni, bez przesądów. Lepiej mniej, ale tylko prawdziwe wymysły, które dosłownie występują w rozmowach.\n` + extra,
    polish: (month, bullets) => `DODATEK "einleitung": Z tych punktów napisz 2–4 żywe, rzeczowe zdania w tonie kronikarza wiejskiego (własnymi słowami – NIE zaczynaj od „W ${month}” i nie przepisuj punktów dosłownie; żadnych dalszych faktów; liczby i nazwiska przejmij dokładnie):\n${bullets}\n`,
    answer: (polish) => `\nOdpowiedz jako JSON: {${polish ? `"einleitung":"...",` : ""}"gerede":[{"begriff":"nazwa","art":"urząd|rada|instytucja|danina|zasada|obyczaj|idea","was":"jedno krótkie zdanie: co ludzie o tym mówią","stichwort":"jedno słowo dokładnie tak, jak występuje w rozmowach"}]}`,
    termOk: (_keyword, _term) => true,
    cleanWas: (s) => s.replace(/,? mimo że .*$/, "").replace(/\s*\((?:nie )?na liście[^)]*\)/g, ""),
  },

  tagMd: { neu: "**Nowe:** ", weg: "**Zniknęło:** ", plus: "▲ ", minus: "▼ ", info: "" },
  mdTalkTitle: "O czym mówiła wieś",
  mdGossipTitle: "O czym mówi wieś (tylko w gadaniu, nie w symulacji)",
  mdTalkEntry: (term, art, was, n, example) =>
    `- **${term}**${art ? ` (${art})` : ""} – ${was} *(w ${n} ${n === 1 ? "rozmowie" : "rozmowach"})*${example ? `\n  > ${example}` : ""}`,
  mdStatus: { pending: "*Analiza rozmów wciąż trwa …*", off: "*Bez AI nie ma analizy rozmów – tylko liczba słów kluczowych poniżej.*", none: "*Brak lub za mało protokołów rozmów z tego okresu.*", failed: "*Analiza AI się nie powiodła.*", nothing: "*Nic nowego w gadaniu.*" },
  mdKeywords: (dialogues, list) => `**Słowa kluczowe** (rozmowy z ich wzmianką, z ${dialogues}): ${list}`,
  mdFooter: (introAi, kiGossip) => `-# Wygenerowano z symulacji${introAi ? "; wstęp i analiza rozmów z Nemotronem" : kiGossip ? "; analiza rozmów z Nemotronem" : ""}.`,
};

export const T = tx({ en, de, pl });
