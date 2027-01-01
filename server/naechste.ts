// [What comes next] The Land tab shows which expansions are near and what they still wait for (server/naechste.ts, class Naechste, sim.naechste).
// Buildings take their conditions from the council's projects (entwicklung.ts), so there is no second list of those; the others stand here with the numbers
// of their own module. What has begun, or can never begin here (a harbour without a sea), is left out.
import { ANGEL } from "./angeln.ts";
import { WAGEN } from "./eiswagen.ts";
import { SCHEUCHE } from "./vogelscheuche.ts";
import type { Stats } from "../shared/protocol.ts";
import type { Sim } from "./sim.ts";
import { AUSFLUG } from "./ausflug.ts";
import { FLOH } from "./flohmarkt.ts";
import { NACHTMARKT } from "./nachtmarkt.ts";
import { PILZE } from "./pilze.ts";
import { RAD } from "./rad.ts";
import { LAGER } from "./zeltlager.ts";
import { BAUM } from "./baumhaus.ts";
import { BUCH } from "./leihbuch.ts";
import { NACHT } from "./kuerbisnacht.ts";
import { ZIRKUS } from "./zirkus.ts";
import { WASCH } from "./waschtag.ts";
import { DRACHEN } from "./drachentag.ts";
import { FEGER } from "./feger.ts";
import { KAPSEL } from "./zeitkapsel.ts";
import { KISTE } from "./seifenkiste.ts";
import { STORCH } from "./storchennest.ts";
import { FLASCHE } from "./flaschenpost.ts";
import { RAFT } from "./flossrennen.ts";
import { ABEND } from "./abend.ts";
import { BIBER } from "./biber.ts";
import { T } from "./text/naechste.ts";

type Key = keyof Stats & string;
/** expansions that begin with a building of the council */
const BUILT: [Key, string][] = [["orchard", "obstgarten"], ["harbour", "hafen"], ["deepMine", "tiefschacht"], ["print", "druckerei"], ["inventors", "erfinderhaus"], ["cellar", "kelterei"], ["mail", "posthaus"], ["museum", "museum"], ["fashion", "faerberei"], ["coffee", "kaffeehaus"], ["academy", "akademie"], ["forecast", "wetterwarte"], ["coach", "kutschstation"], ["alchemy", "alchemie"], ["studio", "malstube"], ["steam", "maschinenhaus"], ["falconry", "taubenhaus"], ["rail", "bahnhof"], ["gas", "gaswerk"], ["theatre", "theater"], ["fund", "kassenhaus"], ["wire", "telegrafenamt"], ["photo", "fotoatelier"], ["ball", "sportplatz"], ["hotel", "hotel"], ["bees", "imkerei"], ["zoo", "zoo"], ["power", "dynamo"], ["dairy", "kaeserei"], ["soap", "seifensiederei"], ["salt", "saline"], ["paper", "papiermuehle"], ["bell", "glockengiesserei"], ["toys", "spielzeug"], ["phone", "fernsprechamt"], ["film", "kino"], ["tram", "remise"], ["plots", "kleingarten"], ["barber", "barbierstube"], ["radio", "sendehaus"], ["car", "garage"], ["furniture", "tischlerei"], ["swim", "badestelle"], ["ice", "eiskeller"], ["dentist", "zahnstube"], ["plane", "flugfeld"], ["pastry", "konditorei"], ["park", "stadtpark"], ["wheel", "riesenrad"], ["cable", "seilbahn"], ["oven", "backofen"], ["clocktower", "uhrturm"], ["palms", "palmenhaus"], ["press", "redaktion"], ["steamer", "dampfersteg"], ["vet", "tierarztpraxis"], ["sleuth", "detektei"], ["ski", "skihuette"], ["caravan", "karawanserei"], ["nature", "botanik"], ["country", "teehaus"], ["mountains", "aquaedukt"], ["plains", "windmuehle"], ["woods", "korbmacherei"], ["salvage", "altbauhof"], ["survey", "vermessung"], ["openair", "hangbuehne"], ["shovel", "baggerhalle"], ["tubes", "rohrpost"], ["choc", "schokofabrik"], ["lost", "fundbuero"], ["taps", "wasserturm"], ["statue", "springbrunnen"], ["maze", "irrgarten"], ["nursery", "kinderstube"], ["tower", "signalturm"], ["store", "kaufhaus"], ["dome", "sternwarte"]];
const season = (s: Sim, a: number, b: number, name: string) => { const d = s.dayAbs() % 360; return d >= a && d < b ? [] : [name]; };
/** the others: people, days, and what else */
const OWN: [Key, number, number, ((s: Sim) => string[])?][] = [
  ["trips", AUSFLUG.people, 0], ["mushrooms", PILZE.people, 0, (s) => season(s, PILZE.from, PILZE.to, T.autumn)], ["raising", 35, 40], ["flea", FLOH.people, 0, (s) => (s.season() === "winter" ? [T.spring] : [])], ["nightMarket", NACHTMARKT.people, 120, (s) => season(s, ...NACHTMARKT.summer, T.summer)], ["ruin", 45, 60], ["crew", 50, 0], ["band", 50, 150], ["night", 55, 120], ["circus", ZIRKUS.people, 720, (s) => season(s, ...ZIRKUS.summer, T.summer)],
  ["gardens", 60, 170], ["bikes", RAD.people, 0, (s) => [...(s.buildings.some((b) => b.kind === "erfinderhaus" && b.construction === undefined) ? [] : [T.build(s.entw.projectName("erfinderhaus"))]), ...(s.entw.roadGrade() > 0 ? [] : [T.build(s.entw.projectName("schotterwege"))])]],
  ["angling", ANGEL.people, 0], ["evening", ABEND.people, 0], ["beavers", BIBER.people, BIBER.day],
  ["scare", SCHEUCHE.people, 0],
  ["icecart", WAGEN.people, 0],
  ["treehouse", BAUM.people, 0, (s) => { const n = BAUM.kids - s.baumhaus.children(); return n > 0 ? [T.kids(n)] : []; }],
  ["pumpkins", NACHT.people, 0, (s) => [...(s.lauben.house() ? [] : [T.build(s.entw.projectName("kleingarten"))]), ...season(s, NACHT.from, NACHT.to, T.autumn)]],
  ["wash", WASCH.people, 0, (s) => (s.season() === "winter" ? [T.spring] : [])], ["kite", DRACHEN.people, 0, (s) => season(s, DRACHEN.from, DRACHEN.to, T.autumn)], ["sweep", FEGER.people, 0], ["storks", STORCH.people, 0, (s) => season(s, STORCH.come[0], STORCH.come[1] + 1, T.spring)], ["soapbox", KISTE.people, 0, (s) => season(s, KISTE.from, KISTE.to + 1, T.spring)], ["capsule", KAPSEL.people, 0], ["bottle", FLASCHE.people, 0, (s) => (s.season() === "winter" ? [T.spring] : [])], ["raft", RAFT.people, 0, (s) => season(s, RAFT.from, RAFT.to + 1, T.summer)],
  ["books", BUCH.people, 0, (s) => (s.leihbuch.house() ? [] : [T.build(s.entw.projectName("schulhaus"))])],
  ["camp", LAGER.people, 0, (s) => { const n = LAGER.kids - s.zeltlager.children(); return [...(n > 0 ? [T.kids(n)] : []), ...season(s, LAGER.from, LAGER.to, T.summer)]; }],
  ["thought", 65, 150], ["newcomers", 65, 180], ["fair", 70, 150], ["rival", 70, 240, (s) => (s.nachbarn.towns.length ? [] : [T.town])], ["riddle", 80, 240], ["saints", 90, 240], ["daughter", 130, 600],
];
interface Next { k: string; need: string[] }
/** so many lines, and at most so many of them that wait for nothing any more */
const SHOW = 6, READY = 3;

export class Naechste {
  private at = -1; private last: Next[] = []; private list: Next[] = [];
  constructor(private s: Sim) {}
  /** the nearest ones first; `st` = the finished statistics, whatever has a view there has begun */
  view(st: Partial<Stats>): Next[] | undefined {
    const s = this.s, now = Math.floor(s.T / 60); if (now !== this.at) {
      this.at = now; const pop = s.reife.people(), d = s.dayAbs(), O: { k: string; need: string[]; far: number }[] = [];
      const add = (k: Key, people: number, day: number, more: string[], vote?: number) => { const p = Math.max(0, people - pop), t = Math.max(0, day - d); O.push({ k, need: [...(p ? [T.people(p)] : []), ...(t ? [T.days(t)] : []), ...more, ...(!p && !t && !more.length ? [vote !== undefined ? T.vote(vote) : T.soon] : [])], far: p / 5 + t / 60 + more.length * 2 }); };
      for (const [k, id] of BUILT) { if (st[k] !== undefined) continue; const w = s.entw.waiting(id, T.build, T.know); if (w) add(k, w.people, 0, w.more, w.taler); }
      for (const [k, people, day, more] of OWN) if (st[k] === undefined) add(k, people, day, more?.(s) ?? []);
      let n = 0; const L = O.sort((a, b) => a.far - b.far), out = ({ k, need }: Next): Next => ({ k, need }); this.list = L.map(out); this.last = L.filter((o) => o.far > 0 || n++ < READY).slice(0, SHOW).map(out);
    }
    return this.last.length ? this.last : undefined;
  }
  /** everything that may still come; only sent when somebody asks for it (message "next") */
  all(): Next[] { return this.list; }
  /** how many the short list leaves out */
  get more(): number { return this.list.length - this.last.length; }
}
