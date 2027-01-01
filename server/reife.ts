// [Maturity] How much a village can bear (server/reife.ts, class Reife, sim.reife). Every hardship asks here before it strikes.
//  • Four things count: the age of the village, the number of people, how densely the settled land is lived on and what they have
//    learned (true discoveries). People get time to grow and learn before nature turns against them.
//  • `level(gate)` is 0 (spared) to 1 (full force). The weakest of the four decides, so a big town that is young, an old one
//    that is small, a large one that is spread out thinly and one that knows nothing yet are all spared.
//  • This holds for what happens by itself. God mode (the buttons) is exempt: whoever presses gets the event at any time.
//  • Measured density (people per 100 settled tiles): new village 3.2–3.4, 63 people on day 62: 3.75, 114 people on day 134: 4.5.
import type { Sim } from "./sim.ts";
import type { GateName, MaturityView } from "../shared/protocol.ts";
import { clamp } from "./rng.ts";

type Range = readonly [from: number, full: number];
interface GateDef { day: Range; people: Range; density: Range; learned: Range }
export const GATES = {
  /** storms, and the damage they do to works */
  storm: { day: [90, 360], people: [55, 110], density: [3.4, 4.8], learned: [5, 10] },
  /** wolves, a lost child, murrain in the barns */
  wild: { day: [120, 420], people: [60, 120], density: [3.5, 4.8], learned: [6, 12] },
  /** a house burns down */
  fire: { day: [150, 540], people: [65, 130], density: [3.7, 5], learned: [6, 12] },
  /** floods and failed harvests */
  disaster: { day: [240, 720], people: [75, 150], density: [3.8, 5.2], learned: [8, 14] },
  /** fever and pestilence; krankheit.ts adds its own limits (SERIOUS) */
  illness: { day: [120, 600], people: [80, 180], density: [3.8, 5.5], learned: [7, 14] },
  /** hard frosts; the first winter (days 270–359) is always mild */
  frost: { day: [360, 1080], people: [60, 160], density: [3.6, 5.5], learned: [8, 14] },
  /** dry summers; the first summer is always a normal one */
  drought: { day: [360, 1080], people: [75, 180], density: [3.8, 5.5], learned: [8, 14] },
  /** poachers and smugglers: a nuisance, not a danger */
  poaching: { day: [150, 540], people: [70, 160], density: [3.8, 5.5], learned: [6, 12] },
  /** a robber band on the trade roads */
  robbers: { day: [300, 1080], people: [90, 200], density: [4, 6], learned: [8, 14] },
  /** the council may banish those who offend again and again: a small village needs everybody */
  banish: { day: [120, 540], people: [60, 140], density: [3.5, 5], learned: [5, 10] },
  /** quarrels over an inheritance that end in court */
  estates: { day: [120, 540], people: [60, 140], density: [3.5, 5], learned: [5, 10] },
  /** boats overturn */
  water: { day: [150, 540], people: [65, 140], density: [3.6, 5], learned: [7, 13] },
  /** the very old need somebody to look after them; before that they simply manage */
  care: { day: [180, 720], people: [60, 140], density: [3.5, 5], learned: [6, 11] },
  /** fruit blight in the orchard */
  blight: { day: [360, 1080], people: [70, 160], density: [3.8, 5.2], learned: [8, 14] },
  /** bought votes, and a head of the village who is voted out */
  intrigue: { day: [240, 900], people: [90, 180], density: [4, 5.5], learned: [8, 14] },
  /** the ditches fill up and the water goes foul */
  foul: { day: [240, 900], people: [70, 160], density: [3.8, 5.4], learned: [6, 12] },
  /** beer goes sour, brawls at the inn */
  brew: { day: [240, 900], people: [75, 170], density: [3.8, 5.4], learned: [7, 13] },
  /** boar in the fields, foxes in the henhouse */
  vermin: { day: [180, 720], people: [60, 150], density: [3.6, 5.2], learned: [6, 12] },
  /** dares that end badly, children who run away, wanderers who never come back */
  youth: { day: [180, 720], people: [65, 140], density: [3.6, 5], learned: [6, 12] },
  /** grave petitions: mercy, sickness, hunger, leaving for good (only while petitions are switched on) */
  gravity: { day: [180, 720], people: [70, 150], density: [3.6, 5], learned: [7, 12] },
  /** families who fled from somewhere else ask for a roof */
  refuge: { day: [360, 1080], people: [90, 180], density: [4, 5.5], learned: [9, 15] },
  /** rising rents and unrest in a town */
  unrest: { day: [540, 1440], people: [140, 240], density: [4.4, 6], learned: [12, 18] },
  /** a war between others passes through: the last gate of all */
  war: { day: [1080, 2160], people: [150, 260], density: [4.6, 6.2], learned: [14, 20] },
  /** ships are wrecked, storm surges in the harbour */
  sea: { day: [420, 1200], people: [80, 170], density: [3.8, 5.2], learned: [9, 15] },
  /** cave-ins and flooding in the deep mine */
  shaft: { day: [300, 960], people: [75, 160], density: [3.8, 5.2], learned: [8, 14] },
  /** bankruptcies and a run on the bank */
  ruin: { day: [720, 1620], people: [150, 250], density: [4.4, 6], learned: [13, 19] },
  /** rumours in print, forbidden pamphlets */
  print: { day: [600, 1500], people: [110, 220], density: [4.2, 5.8], learned: [15, 21] },
  /** the first winter of the daughter village is a hungry one */
  daughter: { day: [900, 1980], people: [140, 250], density: [4.4, 6], learned: [12, 18] },
  /** suspicion and spite towards newcomers */
  friction: { day: [300, 960], people: [80, 170], density: [3.8, 5.2], learned: [8, 14] },
  /** sabotage, tolls and people who leave for the rival town */
  rivalry: { day: [480, 1320], people: [95, 200], density: [4, 5.6], learned: [10, 16] },
  /** scaffolds fall, building costs more than was said */
  scaffold: { day: [420, 1260], people: [90, 190], density: [4, 5.6], learned: [11, 17] },
  /** trials for heresy */
  heresy: { day: [540, 1440], people: [110, 210], density: [4.2, 5.8], learned: [12, 18] },
  /** broken bones, wounds that turn bad, failed cures, quacks */
  quacks: { day: [300, 1080], people: [80, 180], density: [3.8, 5.4], learned: [8, 14] },
  /** smugglers and burglars at night */
  smuggling: { day: [360, 1200], people: [100, 200], density: [4, 5.8], learned: [9, 15] },
  /** dogs that bite and dogs that kill sheep */
  rabid: { day: [240, 840], people: [60, 150], density: [3.5, 5], learned: [6, 11] },
  /** grave robbers, and a curse that people believe in */
  curse: { day: [300, 960], people: [65, 160], density: [3.6, 5.2], learned: [7, 13] },
  /** pickpockets, false coins and brawls at the fair */
  fair: { day: [360, 1080], people: [85, 180], density: [3.8, 5.4], learned: [8, 14] },
  /** explosions, ruined inventors and fear of machines */
  invent: { day: [480, 1320], people: [95, 200], density: [4, 5.6], learned: [11, 17] },
  /** false relics and a split in the church */
  schism: { day: [540, 1440], people: [110, 215], density: [4.2, 5.8], learned: [12, 18] },
  /** broken banks, floods and quarrels over water */
  dam: { day: [480, 1380], people: [110, 210], density: [4, 5.6], learned: [11, 17] },
  /** vinegar, burst barrels, too much from the barrel */
  cellar: { day: [360, 1080], people: [80, 170], density: [3.8, 5.2], learned: [8, 14] },
  /** lost mailbags and letters that others have read */
  mail: { day: [360, 1140], people: [85, 180], density: [3.8, 5.4], learned: [9, 15] },
  /** thin ice on the river */
  ice: { day: [300, 900], people: [60, 150], density: [3.5, 5], learned: [6, 12] },
  /** panic under a dark sun, false prophets */
  omens: { day: [420, 1260], people: [85, 180], density: [3.8, 5.4], learned: [8, 14] },
  /** thefts and forgeries in the museum */
  museum: { day: [600, 1500], people: [110, 210], density: [4.2, 5.6], learned: [12, 18] },
  /** the hot spring dries up */
  spring: { day: [480, 1380], people: [100, 200], density: [4, 5.6], learned: [10, 16] },
  /** stolen instruments and a band that falls out */
  music: { day: [240, 900], people: [60, 150], density: [3.5, 5], learned: [5, 11] },
  /** moths, and quarrels about decent clothes */
  fashion: { day: [360, 1080], people: [80, 170], density: [3.8, 5.2], learned: [8, 14] },
  /** slugs and sabotage before the flower show */
  garden: { day: [300, 960], people: [70, 160], density: [3.6, 5], learned: [6, 12] },
  /** lost in the fog, avalanches */
  mountain: { day: [360, 1140], people: [70, 165], density: [3.6, 5.2], learned: [7, 13] },
  /** the wrong person under suspicion */
  riddle: { day: [420, 1200], people: [90, 185], density: [3.8, 5.4], learned: [8, 14] },
  /** gambling debts, a ban on coffee */
  coffee: { day: [540, 1440], people: [110, 210], density: [4.2, 5.6], learned: [12, 18] },
  /** scholars who fall out, made-up results */
  academy: { day: [540, 1500], people: [95, 200], density: [4, 5.6], learned: [12, 18] },
  /** a wrong forecast in the harvest */
  weather: { day: [300, 1020], people: [70, 160], density: [3.6, 5], learned: [6, 12] },
  /** highwaymen, broken axles */
  coach: { day: [480, 1320], people: [90, 185], density: [3.9, 5.4], learned: [10, 16] },
  /** an explosion, gold makers */
  alchemy: { day: [480, 1380], people: [85, 180], density: [3.9, 5.4], learned: [10, 16] },
  /** forgeries, portraits that are too honest */
  studio: { day: [420, 1200], people: [80, 175], density: [3.8, 5.3], learned: [9, 15] },
  /** smoke, a burst boiler, strikes */
  steam: { day: [840, 1800], people: [125, 230], density: [4.4, 5.8], learned: [18, 26] },
  /** a frame that collapses */
  raising: { day: [120, 540], people: [45, 120], density: [2.6, 4.2], learned: [2, 7] },
  /** the fire crew asleep, the well empty */
  crew: { day: [180, 720], people: [60, 145], density: [3.2, 4.8], learned: [4, 10] },
  /** a lost falcon, sick pigeons */
  birds: { day: [240, 840], people: [65, 150], density: [3.3, 4.8], learned: [5, 11] },
  /** cows on the line, a derailment */
  rail: { day: [960, 1980], people: [150, 260], density: [4.6, 6], learned: [20, 28] },
  /** a gas leak, a balloon gone with the wind */
  gas: { day: [900, 1920], people: [140, 250], density: [4.5, 5.9], learned: [19, 27] },
  /** a flop, a forbidden play */
  theatre: { day: [600, 1560], people: [120, 220], density: [4.3, 5.7], learned: [14, 20] },
  /** a run on the mutual fund, a cash box that does not add up */
  fund: { day: [1080, 1980], people: [80, 180], density: [3.8, 5.3], learned: [10, 16] },
  /** garbled telegrams, a broken wire */
  wire: { day: [960, 1980], people: [150, 260], density: [4.6, 6], learned: [20, 28] },
  /** a ghost on the plate, a picture that shows too much */
  photo: { day: [600, 1500], people: [90, 185], density: [3.9, 5.4], learned: [11, 17] },
  /** a brawl at the match, a broken leg */
  ball: { day: [420, 1260], people: [65, 155], density: [3.5, 5], learned: [6, 12] },
  /** bed bugs, quarrels with day trippers */
  hotel: { day: [1020, 2040], people: [155, 265], density: [4.6, 6], learned: [20, 28] },
  /** the lion gets out, the tent falls, somebody runs away with the circus */
  circus: { day: [720, 1560], people: [70, 165], density: [3.6, 5.1], learned: [7, 13] },
  /** a child is lost on a school trip */
  trip: { day: [150, 900], people: [42, 135], density: [3, 4.8], learned: [3, 11] },
  /** an angry swarm on the square */
  bees: { day: [180, 960], people: [45, 140], density: [3.1, 4.9], learned: [3, 11] },
  /** a paper lantern sets fire to a stall */
  lantern: { day: [240, 1020], people: [50, 145], density: [3.2, 4.9], learned: [4, 12] },
  /** somebody rides into the market stalls */
  bike: { day: [600, 1440], people: [75, 175], density: [3.7, 5.2], learned: [9, 16] },
  /** an animal gets out of the zoo */
  zoo: { day: [780, 1620], people: [90, 185], density: [3.9, 5.3], learned: [9, 16] },
  /** no electric light for days */
  power: { day: [1140, 2160], people: [165, 275], density: [4.8, 6.2], learned: [21, 29] },
  /** somebody picks the wrong mushroom */
  mushroom: { day: [180, 960], people: [45, 140], density: [3.1, 4.9], learned: [3, 11] },
  /** cheese spoils or is stolen */
  dairy: { day: [300, 1080], people: [55, 150], density: [3.3, 5], learned: [5, 13] },
  /** [Evening classes] two teachers teach the opposite */
  twoteachers: { day: [300, 1140], people: [70, 162], density: [3.5, 5.1], learned: [7, 14] },
  /** [Beavers] the pond reaches the gardens */
  beaverpond: { day: [210, 960], people: [52, 142], density: [3.1, 4.8], learned: [4, 12] },
  /** [Soap maker] a batch that turns everybody green */
  greensoap: { day: [360, 1200], people: [76, 168], density: [3.6, 5.1], learned: [8, 14] },
  /** [Salt works] the spring runs weak for a season */
  brine: { day: [540, 1440], people: [92, 186], density: [3.9, 5.3], learned: [10, 17] },
  /** [Paper mill] thieves on the washing lines */
  rags: { day: [660, 1620], people: [112, 210], density: [4.1, 5.5], learned: [12, 19] },
  /** [Bell foundry] the bell cracks at its first ring */
  crackedbell: { day: [780, 1800], people: [132, 232], density: [4.3, 5.7], learned: [14, 21] },
  /** the puppets offend somebody */
  toys: { day: [360, 1140], people: [62, 155], density: [3.4, 5], learned: [6, 13] },
  /** the operator listens in, a storm silences the lines */
  phone: { day: [1080, 2100], people: [155, 265], density: [4.7, 6.1], learned: [20, 28] },
  /** a film catches fire */
  film: { day: [1200, 2220], people: [172, 282], density: [4.9, 6.3], learned: [22, 30] },
  /** the tram hits a cart */
  tram: { day: [1320, 2400], people: [200, 310], density: [5.2, 6.6], learned: [24, 32] },
  /** a roof leaks after a repair, a stranger disappears with the deposit */
  repair: { day: [150, 720], people: [45, 135], density: [3, 4.7], learned: [2, 10] },
  /** somebody helps themselves in the allotments */
  plot: { day: [240, 960], people: [45, 140], density: [3.1, 4.9], learned: [4, 12] },
  /** an heirloom is sold by mistake */
  flea: { day: [300, 1080], people: [52, 148], density: [3.2, 5], learned: [5, 13] },
  /** a haircut goes wrong */
  barber: { day: [330, 1110], people: [58, 152], density: [3.3, 5], learned: [6, 13] },
  /** a false report on the radio */
  radio: { day: [1260, 2280], people: [182, 292], density: [5, 6.4], learned: [23, 31] },
  /** the motor car ends up in the pond */
  car: { day: [1380, 2460], people: [212, 322], density: [5.3, 6.7], learned: [25, 33] },
  /** a chair gives way under a guest */
  chair: { day: [180, 780], people: [42, 138], density: [3.05, 4.8], learned: [3, 11] },
  /** a cramp in the middle of the river */
  swim: { day: [210, 840], people: [48, 142], density: [3.1, 4.9], learned: [4, 12] },
  /** the ice house thaws */
  icehouse: { day: [400, 1140], people: [58, 150], density: [3.2, 5], learned: [5, 13] },
  /** a storm takes the tents of the camp */
  camp: { day: [420, 1200], people: [64, 156], density: [3.3, 5], learned: [6, 14] },
  /** the wrong tooth is pulled */
  tooth: { day: [540, 1380], people: [94, 190], density: [3.9, 5.4], learned: [9, 18] },
  /** the flying machine comes down on a roof */
  plane: { day: [1500, 2640], people: [232, 342], density: [5.5, 6.9], learned: [26, 34] },
  /** a branch breaks under the tree house */
  branch: { day: [150, 720], people: [42, 134], density: [3, 4.7], learned: [2, 10] },
  /** a prank on pumpkin night goes too far */
  prank: { day: [240, 900], people: [48, 144], density: [3.1, 4.9], learned: [4, 12] },
  /** somebody recognises themselves in a novel */
  book: { day: [420, 1200], people: [68, 162], density: [3.4, 5.1], learned: [7, 15] },
  /** the wedding cake collapses */
  cake: { day: [510, 1320], people: [88, 184], density: [3.8, 5.3], learned: [9, 17] },
  /** a rowing boat in the park tips over */
  boat: { day: [780, 1680], people: [122, 222], density: [4.3, 5.8], learned: [13, 22] },
  /** somebody slips off the stepping stones */
  ford: { day: [150, 540], people: [55, 130], density: [3.5, 5], learned: [5, 10] },
  /** rock comes down in a tunnel that is being dug, with people inside */
  tunnel: { day: [540, 1500], people: [95, 200], density: [4, 5.6], learned: [11, 17] },
  /** a red sock in the wash of the whole village */
  sock: { day: [120, 480], people: [48, 120], density: [3.4, 4.8], learned: [5, 10] },
  /** a kite in the church tower */
  kite: { day: [150, 540], people: [53, 125], density: [3.4, 4.8], learned: [5, 10] },
  /** a brush stuck in a chimney and a house full of smoke */
  soot: { day: [180, 600], people: [63, 135], density: [3.5, 5], learned: [6, 11] },
  /** a great discovery that turns out to be a fly */
  lens: { day: [720, 1800], people: [132, 235], density: [4.4, 5.8], learned: [14, 21] },
  /** the lift of the department store stops between two floors */
  lift: { day: [1080, 2160], people: [182, 290], density: [4.9, 6.4], learned: [21, 29] },
  /** the lamp on the signal tower goes out in a storm */
  lamp: { day: [480, 1380], people: [112, 205], density: [4, 5.5], learned: [11, 17] },
  /** a letter that was meant for somebody else */
  letter: { day: [60, 360], people: [38, 110], density: [3.3, 4.7], learned: [4, 9] },
  /** a raft falls apart in midstream */
  raftwreck: { day: [120, 480], people: [53, 122], density: [3.4, 4.8], learned: [5, 10] },
  /** the nursery comes back with one child too few or too many */
  headcount: { day: [210, 720], people: [78, 150], density: [3.6, 5.1], learned: [7, 12] },
  /** somebody is still in the maze at supper time */
  hedge: { day: [540, 1440], people: [113, 208], density: [4, 5.5], learned: [11, 17] },
  /** the statue looks nothing like the person */
  likeness: { day: [600, 1560], people: [123, 218], density: [4.2, 5.6], learned: [12, 18] },
  /** a water pipe bursts; in winter the street becomes an ice rink */
  pipe: { day: [780, 1860], people: [153, 255], density: [4.6, 6], learned: [16, 23] },
  /** a stork nest on the chimney, or a year without storks */
  nest: { day: [40, 330], people: [36, 95], density: [3.2, 4.7], learned: [3, 8] },
  /** a soapbox without brakes ends in a kitchen garden */
  brakes: { day: [130, 500], people: [58, 125], density: [3.4, 4.8], learned: [5, 10] },
  /** two people swear that the same umbrella is theirs */
  umbrella: { day: [190, 700], people: [73, 145], density: [3.6, 5], learned: [7, 12] },
  /** nobody remembers where the time capsule was buried */
  buried: { day: [400, 1200], people: [93, 170], density: [3.8, 5.2], learned: [9, 15] },
  /** a vat runs over in the chocolate factory */
  vat: { day: [660, 1680], people: [133, 228], density: [4.3, 5.7], learned: [13, 19] },
  /** the cable car stops halfway in the wind */
  gondola: { day: [860, 2000], people: [173, 285], density: [4.7, 6.1], learned: [17, 24] },
  /** the loaves in the village oven get mixed up */
  loaves: { day: [50, 340], people: [38, 98], density: [3.2, 4.7], learned: [3, 8] },
  /** the biggest fish of the contest was bought */
  bought: { day: [110, 450], people: [56, 124], density: [3.4, 4.8], learned: [5, 10] },
  /** the clock on the tower is wrong, and everybody believes it */
  wrongclock: { day: [320, 980], people: [88, 165], density: [3.7, 5.1], learned: [8, 14] },
  /** a plant climbs out of the palm house and takes the street */
  vine: { day: [560, 1500], people: [120, 215], density: [4.1, 5.6], learned: [11, 18] },
  /** a headline that was made up */
  falsehood: { day: [740, 1800], people: [150, 250], density: [4.5, 5.9], learned: [15, 22] },
  /** the paddle steamer runs onto a sandbank */
  aground: { day: [900, 2060], people: [188, 296], density: [4.9, 6.3], learned: [19, 27] },
  /** a scarecrow is taken for the elder */
  lookalike: { day: [60, 360], people: [40, 100], density: [3.2, 4.7], learned: [3, 8] },
  /** the ice cream cart rolls off by itself */
  cartroll: { day: [180, 620], people: [64, 134], density: [3.5, 4.9], learned: [6, 11] },
  /** the patients at the vet go home with the wrong people */
  mixup: { day: [340, 1020], people: [94, 172], density: [3.8, 5.2], learned: [8, 14] },
  /** the detective accuses the wrong person */
  wrongman: { day: [580, 1540], people: [124, 220], density: [4.2, 5.6], learned: [11, 18] },
  /** [Rebuilding] a wall falls the wrong way */
  wall: { day: [240, 780], people: [60, 130], density: [3.5, 4.9], learned: [6, 11] },
  /** [Moving day] a house on rollers stops halfway */
  stuck: { day: [330, 900], people: [52, 124], density: [3.4, 4.8], learned: [5, 10] },
  /** [Earthworks] a pond leaks, a bank slips */
  leak: { day: [200, 720], people: [50, 120], density: [3.3, 4.8], learned: [4, 9] },
  /** [Salvage yard] somebody finds their own front door for sale */
  frontdoor: { day: [360, 1040], people: [72, 150], density: [3.6, 5], learned: [7, 12] },
  /** [Country] snares in the reserve, a hole in the botanical garden */
  poacher: { day: [420, 1170], people: [85, 175], density: [3.7, 5.3], learned: [7, 14] },
  /** [Country] the express stands in the snow */
  stuck_train: { day: [720, 1620], people: [160, 260], density: [4.4, 6], learned: [12, 20] },
  /** [Desert] a wall of sand comes over the houses */
  sandstorm: { day: [390, 1110], people: [70, 155], density: [3.5, 5.1], learned: [6, 13] },
  /** [Far trade] camels eat the gardens */
  camels: { day: [450, 1260], people: [90, 180], density: [3.8, 5.4], learned: [8, 15] },
  /** [Coast] the highest tide comes into the gardens */
  springtide: { day: [360, 1080], people: [66, 150], density: [3.5, 5.1], learned: [6, 13] },
  /** [Mountains] stones come down on the road */
  rockfall: { day: [420, 1200], people: [80, 170], density: [3.7, 5.3], learned: [7, 14] },
  /** [Plains] a half-tamed horse throws its rider */
  bolt: { day: [240, 800], people: [58, 128], density: [3.4, 4.9], learned: [4, 11] },
  /** [Plains] the dry grass burns */
  grassfire: { day: [380, 1120], people: [70, 160], density: [3.6, 5.2], learned: [6, 13] },
  /** [Deep forest] the pig eats the truffles */
  snout: { day: [300, 940], people: [76, 150], density: [3.6, 5], learned: [6, 12] },
  /** [Bushes] caterpillars eat the bushes bare */
  caterpillars: { day: [180, 760], people: [44, 118], density: [3.1, 4.8], learned: [3, 11] },
  /** [Duck race] real ducks lead the field astray */
  ducks: { day: [420, 1140], people: [86, 164], density: [3.7, 5.1], learned: [8, 13] },
  /** [Surveyor] two maps disagree */
  boundary: { day: [540, 1460], people: [112, 206], density: [4.1, 5.5], learned: [10, 17] },
  /** [Hillside stage] the echo joins in */
  echo: { day: [720, 1760], people: [142, 242], density: [4.4, 5.8], learned: [14, 21] },
  /** [Steam shovel] it digs in the wrong garden */
  wrongdig: { day: [900, 2060], people: [186, 294], density: [4.9, 6.3], learned: [18, 26] },
  /** the ski slope comes down */
  avalanche: { day: [760, 1840], people: [154, 256], density: [4.5, 6], learned: [15, 22] },
  /** a capsule gets stuck in the tube mail, or a letter arrives at the wrong end */
  tubejam: { day: [920, 2100], people: [192, 300], density: [4.9, 6.3], learned: [19, 27] },
  /** the Ferris wheel stops with people at the top */
  wheel: { day: [1560, 2700], people: [242, 352], density: [5.6, 7], learned: [27, 35] },
} as const satisfies Record<GateName, GateDef>;
export type Gate = keyof typeof GATES;
/** tiles around a building that count as settled */
const NEAR = 5;

export class Reife {
  private cache?: { day: number; n: number; tiles: number };
  constructor(private s: Sim) {}
  people() { const e = this.s.entw; let n = 0; for (const a of this.s.agents.values()) if (a.alive && !e?.isVisitor(a)) n++; return n; }
  /** land people live on: no water or rock, at most NEAR tiles from a building */
  settled(): number {
    const s = this.s, day = s.dayAbs(), n = s.buildings.length;
    if (this.cache?.day === day && this.cache.n === n) return this.cache.tiles;
    const W = s.map.width, H = s.map.height, seen = new Set<number>();
    for (const b of s.buildings) {
      if (b.kind === "graveyard") continue;
      for (let y = Math.max(0, b.y - NEAR); y < Math.min(H, b.y + b.h + NEAR); y++) for (let x = Math.max(0, b.x - NEAR); x < Math.min(W, b.x + b.w + NEAR); x++) {
        const t = s.map.terrain[y * W + x]; if (t !== "water" && t !== "rock") seen.add(y * W + x);
      }
    }
    this.cache = { day, n, tiles: seen.size }; return seen.size;
  }
  /** true discoveries of the village */
  /** the laws of server/gesetze.ts do not count: more knowledge must not bring trouble earlier */
  learned(): number { return this.s.entw.baseLaws(); }
  /** people per 100 settled tiles */
  density(): number { return this.people() / Math.max(1, this.settled()) * 100; }
  /** 0 = spared, 1 = full force; above the lower limits it starts at 0.1 so that passing them is felt */
  level(g: Gate): number {
    const G: GateDef = GATES[g], ramp = (v: number, [a, b]: Range) => v < a ? 0 : 0.1 + 0.9 * clamp((v - a) / (b - a));
    return Math.min(ramp(this.s.dayAbs(), G.day), ramp(this.people(), G.people), ramp(this.density(), G.density), ramp(this.learned(), G.learned)) * this.s.entw.soften(g); // [Knowledge] some laws make it rarer
  }
  open(g: Gate): boolean { return this.level(g) > 0; }
  view(): MaturityView {
    const K = Object.keys(GATES) as Gate[], shut = K.filter((g) => !this.open(g) && (g !== "gravity" || this.s.bitten.on)).map((gate) => ({ gate, ...this.missing(gate) })).sort((a, b) => Object.keys(a).length - Object.keys(b).length || GATES[a.gate].people[0] - GATES[b.gate].people[0])[0];
    return { day: this.s.dayAbs(), people: this.people(), density: Math.round(this.density() * 10) / 10, learned: this.learned(), gates: Object.fromEntries(K.map((g) => [g, Math.round(this.level(g) * 100) / 100])) as Record<Gate, number>, ...(shut ? { next: shut } : {}) };
  }
  /** what still protects the village from this hardship */
  missing(g: Gate): { day?: number; people?: number; density?: number; learned?: number } {
    const G: GateDef = GATES[g];
    return { ...(this.s.dayAbs() < G.day[0] ? { day: G.day[0] } : {}), ...(this.people() < G.people[0] ? { people: G.people[0] } : {}), ...(this.density() < G.density[0] ? { density: G.density[0] } : {}), ...(this.learned() < G.learned[0] ? { learned: G.learned[0] } : {}) };
  }
}
