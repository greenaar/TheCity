// [Building book] What a shared building has to tell (server/hausbuch.ts, class Hausbuch, sim.hausbuch): how old it is, how much it is used,
// what lies in it and what has been achieved there. The book only watches: it changes nothing in the village and draws no random numbers.
//  • Use: everybody who comes to a building counts once a day; every ten minutes the book looks who is there (hours in use, the busiest hour, the record).
//    Whoever works for a building out of doors, on the fields of a farm for example, counts as well.
//  • Everything else is read from the modules at the moment somebody asks (GET /building?id=…): COUNT names their counters, MAKES the goods.
import type { Building, BuildingKind, BuildingStory } from "../shared/protocol.ts";
import type { Agent, Sim } from "./sim.ts";
import { DAYS_PER_YEAR, MINUTES_PER_DAY } from "../shared/protocol.ts";
import { T } from "./text/hausbuch.ts";
import { goodName } from "./entwicklung.ts";

export const BUCH = { days: 14, look: 10, regulars: 16, marks: [100, 500, 1000, 5000, 10000, 50000, 100000], names: 3 };
type Label = keyof typeof T.count;
/** counters of the modules: [module in sim, field, label]; a list counts its entries */
export const COUNT: Partial<Record<BuildingKind, [string, string, Label][]>> = {
  akademie: [["akademie", "won", "proven"], ["akademie", "tries", "tries"]], alchemie: [["alchemie", "shows", "fireworks"], ["alchemie", "booms", "explosions"]], altbauhof: [["altbauhof", "sold", "sold"]],
  badestelle: [["badestelle", "visits", "bathers"], ["badestelle", "rescued", "rescued"]], badehaus: [["wasser", "baths", "bathers"]], barbierstube: [["barbier", "n", "haircuts"], ["barbier", "bad", "badcuts"]], baggerhalle: [["bagger", "holes", "pits"]],
  sportplatz: [["ballspiel", "played", "matches"], ["ballspiel", "won", "won"], ["ballspiel", "cups", "cups"]], uhrturm: [["uhrmacher", "mended", "mended"]], detektei: [["detektei", "n", "cases"]], hafen: [["hafen", "ships", "ships"], ["hafen", "earned", "earned"], ["hafen", "lost", "wrecks"]],
  bahnhof: [["eisenbahn", "rides", "passengers"], ["eisenbahn", "crashes", "accidents"]], eiskeller: [["eiskeller", "scoops", "scoops"]], erfinderhaus: [["erfinder", "made", "inventions"], ["erfinder", "fails", "fails"]], taubenhaus: [["falken", "pigeons", "pigeons"], ["falken", "letters", "letters"]],
  spritzenhaus: [["feuerwehr", "crew", "crew"], ["feuerwehr", "drills", "drills"], ["feuerwehr", "saved", "firesOut"]], fundbuero: [["fundbuero", "back", "returned"]], gaswerk: [["gaslicht", "lamps", "lamps"], ["gaslicht", "flights", "balloon"]], berghuette: [["gebirge", "guests", "guests"]],
  hangbuehne: [["hangbuehne", "n", "shows"], ["hangbuehne", "guests", "audience"]], spital: [["heiler", "ops", "operations"], ["heiler", "saved", "savedLives"], ["heiler", "births", "births"]], hotel: [["hotel", "guests", "guestsNow"], ["hotel", "total", "guests"], ["hotel", "earned", "earned"]],
  imkerei: [["imker", "hives", "hives"], ["imker", "honey", "honeyLeft"], ["imker", "candles", "candles"]], kaeserei: [["kaeserei", "made", "wheels"], ["kaeserei", "wheels", "ripening"], ["kaeserei", "sold", "sold"]], seifensiederei: [["seife", "made", "soaps"], ["seife", "gifts", "presents"], ["seife", "sold", "sold"]], saline: [["saline", "made", "sacks"], ["saline", "sold", "sold"], ["saline", "earned", "earned"]], papiermuehle: [["papiermuehle", "made", "sheets"], ["papiermuehle", "sold", "sold"], ["papiermuehle", "earned", "earned"]], glockengiesserei: [["glocke", "bells", "bells"], ["glocke", "sold", "sold"], ["glocke", "cracks", "fails"]], kaffeehaus: [["kaffee", "cups", "cupsServed"], ["kaffee", "games", "games"]],
  kassenhaus: [["kasse", "members", "members"], ["kasse", "cash", "cash"], ["kasse", "paid", "paid"]], bankhaus: [["kredit", "loans", "loans"], ["kredit", "done", "repaid"]], kaufhaus: [["kaufhaus", "sold", "sold"]], kelterei: [["keller", "barrels", "barrels"], ["keller", "pressed", "pressed"], ["keller", "tapped", "tapped"]],
  kino: [["kino", "n", "films"], ["kino", "seen", "audience"]], kloster: [["kloster", "books", "copied"], ["kloster", "visits", "guests"]], konditorei: [["konditorei", "sold", "cakes"]], druckerei: [["druck", "shelf", "printed"]], buecherei: [["druck", "shelf", "books"], ["leihbuch", "read", "read"]],
  malstube: [["maler", "total", "portraits"]], maschinenhaus: [["maschine", "belts", "belts"], ["maschine", "hours", "runDays"], ["maschine", "bursts", "accidents"]], museum: [["museum", "pieces", "pieces"], ["museum", "visits", "guests"]], musikpavillon: [["musik", "band", "crew"], ["musik", "concerts", "concerts"]],
  palmenhaus: [["palmenhaus", "visits", "guests"]], fotoatelier: [["photo", "n", "photos"]], posthaus: [["post", "sent", "letters"], ["post", "came", "lettersIn"], ["post", "parcels", "parcels"]], dampfersteg: [["raddampfer", "runs", "trips"], ["raddampfer", "rides", "passengers"]], sendehaus: [["radio", "sets", "sets"]],
  karawanserei: [["rast", "came", "caravans"], ["rast", "earned", "earned"]], riesenrad: [["riesenrad", "rides", "rides"]], rohrpost: [["rohrpost", "sent", "capsules"], ["rohrpost", "jams", "jams"]], schokofabrik: [["schokofabrik", "bars", "bars"], ["schokofabrik", "sold", "sold"]], seilbahn: [["seilbahn", "rides", "passengers"]],
  signalturm: [["signalturm", "nights", "nights"], ["signalturm", "warned", "warned"]], skihuette: [["skihuette", "rides", "rides"]], spielzeug: [["spielzeug", "made", "toys"]], stadtpark: [["stadtpark", "visits", "guests"], ["stadtpark", "rides", "rides"]], sternwarte: [["sternwarte", "looks", "looks"], ["sternwarte", "stars", "stars"]],
  fernsprechamt: [["telefon", "lines", "lines"], ["telefon", "calls", "calls"]], telegrafenamt: [["telegraf", "poles", "poles"], ["telegraf", "sent", "telegrams"]], theater: [["theater", "n", "shows"], ["theater", "troupe", "crew"], ["theater", "flops", "flops"]], therme: [["therme", "total", "bathers"], ["therme", "cured", "cured"]],
  tierarztpraxis: [["tierarzt", "cured", "cured"]], tischlerei: [["tischler", "made", "furniture"]], remise: [["tram", "rides", "passengers"], ["tram", "crashes", "accidents"]], teehaus: [["verbund", "drunk", "cupsServed"]], wetterwarte: [["wetterwarte", "days", "forecasts"], ["wetterwarte", "hits", "cameTrue"]],
  zoo: [["zoo", "L", "animals"], ["zoo", "births", "born"], ["zoo", "visits", "guests"], ["zoo", "escapes", "escapes"]], zahnstube: [["zahn", "pulled", "teeth"]], garage: [["auto", "n", "trips"], ["auto", "km", "distance"]], flugfeld: [["flieger", "n", "flights"], ["flieger", "crashes", "accidents"]],
  obstgarten: [["obst", "trees", "trees"], ["obst", "jars", "jars"]], anleger: [["fluss", "boats", "boats"], ["fluss", "rafts", "rafts"], ["fluss", "caught", "catch"]], dom: [["grosswerk", "pilgrims", "pilgrims"]], hochschule: [["denker", "graduates", "graduates"], ["denker", "debates", "debates"]],
  kutschstation: [["kutsche", "trips", "trips"], ["kutsche", "guests", "passengers"]], irrgarten: [["irrgarten", "n", "guests"]], wasserturm: [["wasserturm", "taps", "taps"], ["wasserturm", "bursts", "accidents"]], mine: [["schacht", "depth", "depth"], ["schacht", "silver", "silver"]], vermessung: [["vermesser", "done", "surveyed"]],
  forsthaus: [["forst", "planted", "planted"], ["forst", "felled", "felled"]], wachstube: [["nacht", "caught", "caught"]], redaktion: [["redaktion", "kids", "crew"], ["redaktion", "sold", "sold"]],
};
/** goods of a workplace and the sources under which economy.ts counts them */
export const MAKES: Partial<Record<BuildingKind, [string, string[]][]>> = {
  bakery: [["brot", ["baecker"]]], mill: [["mehl", ["muehle"]]], wassermuehle: [["mehl", ["muehle"]]], windmuehle: [["mehl", ["muehle"]]], smithy: [["werkzeug", ["schmiede"]], ["naegel", ["schmiede"]], ["spiesse", ["schmiede"]]], smelter: [["eisen", ["schmiede"]]], kiln: [["holzkohle", ["schmiede"]]], mine: [["erz", ["schmiede", "erzader"]]],
  saegewerk: [["bretter", ["zimmerei"]]], woodcutter: [["holz", ["wald", "hain", "floss"]]], forsthaus: [["holz", ["wald", "hain", "floss"]]], brickworks: [["ziegel", ["ziegelei"]]], limekiln: [["kalk", ["kalkofen"]]], glassworks: [["glas", ["glashuette"]]], gerberei: [["leder", ["gerberei"]]],
  toepferei: [["keramik", ["toepferei"]]], brauhaus: [["bier", ["brauerei"]]], imkerei: [["honig", ["imkerei"]]], farm: [["korn", ["acker"]], ["gemuese", ["acker"]], ["kaese", ["stall"]], ["wolle", ["schafe"]]], backofen: [["brot", ["backofen"]]], anleger: [["fisch", ["boot"]]], obstgarten: [["mus", ["mus"]]],
};
/** what is kept in a building that makes nothing itself */
const KEEPS: Partial<Record<BuildingKind, string[]>> = { kornhaus: ["korn", "mehl", "brot"], tavern: ["bier", "brot", "fleisch"], market: ["tuch", "werkzeug", "keramik", "gemuese"], schulhaus: [], hafen: ["holz", "fisch"] };
const SCHOOL = new Set<BuildingKind>(["school", "schulhaus"]), CHURCH = new Set<BuildingKind>(["church", "dom", "kapelle"]);

interface Page { /** day it opened; absent = older than the records */ since?: number; /** people per day, minutes with somebody there; the last entry is yesterday */ days: [number, number][]; total: number; peak: number; peakDay: number; busy: number[]; who: Record<string, number>; marks: [number, number][] }
interface Today { ids: Set<string>; used: number }
export interface HausbuchSave { v: 1; from: number; pages: Record<string, Page>; today: Record<string, [string[], number]>; day: number; weddings: number; funerals: number }

export class Hausbuch {
  pages: Record<string, Page> = {}; /** first day in the book */ from = -1; weddings = 0; funerals = 0;
  private today = new Map<string, Today>(); private day = -1; private next = 0; private list?: { n: number; L: Building[]; /** the tiles around every door */ doors: Map<number, Building> };
  constructor(private s: Sim) {}
  save(): HausbuchSave { return { v: 1, from: this.from, pages: this.pages, today: Object.fromEntries([...this.today].map(([k, t]) => [k, [[...t.ids], t.used]])), day: this.day, weddings: this.weddings, funerals: this.funerals }; }
  load(d?: HausbuchSave) { this.pages = d?.pages ?? {}; this.from = d?.from ?? -1; this.day = d?.day ?? -1; this.weddings = d?.weddings ?? 0; this.funerals = d?.funerals ?? 0; this.today = new Map(Object.entries(d?.today ?? {}).map(([k, [ids, used]]) => [k, { ids: new Set(ids), used }])); this.next = 0; this.list = undefined; }

  /** shared buildings that are open */
  private shared() { const B = this.s.buildings; if (this.list?.n !== B.length) {
    const L = B.filter((b) => b.kind !== "house" && b.kind !== "baustelle"), doors = new Map<number, Building>(), key = (b: Building, i: number, j: number) => (b.door.y + j) * 4096 + b.door.x + i;
    for (const b of L) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if ((i || j) && !doors.has(key(b, i, j))) doors.set(key(b, i, j), b);
    for (const b of L) doors.set(key(b, 0, 0), b); this.list = { n: B.length, L, doors };
  } return this.list; }
  private page(b: Building): Page {
    return this.pages[b.id] ??= { since: this.opened(b), days: [], total: 0, peak: 0, peakDay: 0, busy: new Array(24).fill(0) as number[], who: {}, marks: [] };
  }
  /** when did it open? What stands when the book is begun is looked up, everything later is seen */
  private opened(b: Building): number | undefined {
    const s = this.s, d = s.dayAbs(); if (this.from >= 0 && d > this.from) return d; if (d <= 1) return 0;
    const id = /^bEntw_(.+)$/.exec(b.id)?.[1], first = (g: string) => (s.economy.firsts as Record<string, number>)[`first:${g}`], day = id ? s.entw.builtDay[id]
      : /^b\d+$/.test(b.id) ? 0 : b.kind === "kollegium" ? s.gilden.save().cnt["foundDay:kollegium"] : b.kind === "brickworks" ? first("ziegel") : b.kind === "limekiln" ? first("kalk") : b.kind === "glassworks" ? first("glas") : b.kind === "mine" ? s.smithy.firsts.ore : b.kind === "kiln" ? s.smithy.firsts.coal : b.kind === "smelter" ? s.smithy.firsts.iron : undefined;
    return day !== undefined && day >= 0 ? Math.min(d, Math.floor(day)) : undefined;
  }
  private at(b: Building) { let t = this.today.get(b.id); if (!t) this.today.set(b.id, t = { ids: new Set(), used: 0 }); return t; }
  /** where somebody is at the moment: inside, at work for a building out of doors, or right beside a well, a stall, a grave */
  private place(a: Agent): Building | undefined {
    const s = this.s, t = a.task; if (a.inside) { const b = s.bById.get(a.inside); return b && b.kind !== "house" && b.construction === undefined ? b : undefined; }
    if (!t || a.phase !== "do") return undefined;
    if (t.kind === "work" && a.workId) { const b = s.bById.get(a.workId); if (b && b.kind !== "house" && b.construction === undefined) return b; }
    if (!t.dest) return undefined; const b = this.shared().doors.get(Math.round(t.dest.y) * 4096 + Math.round(t.dest.x)); return b && b.construction === undefined ? b : undefined;
  }
  /** sim.arrive: somebody has arrived */
  visit(a: Agent) { const b = this.place(a); if (b) this.at(b).ids.add(a.info.id); }
  /** every step; looks around every ten minutes */
  step() {
    const s = this.s; if (s.T < this.next) return; this.next = s.T + BUCH.look; const h = Math.floor(s.hour()) % 24, n = new Map<Building, number>();
    for (const a of s.agents.values()) if (a.alive) { const b = this.place(a); if (b) { n.set(b, (n.get(b) ?? 0) + 1); this.at(b).ids.add(a.info.id); } }
    for (const [b, k] of n) { const p = this.page(b); this.at(b).used += BUCH.look; p.busy[h]! += k; if (k > p.peak) { p.peak = k; p.peakDay = s.dayAbs(); } }
  }
  daily() {
    const s = this.s, d = s.dayAbs(); this.list = undefined; if (this.from < 0) { for (const b of this.shared().L) if (b.construction === undefined) this.page(b); this.from = d; }
    const here = new Set(this.shared().L.map((b) => b.id)); for (const id of Object.keys(this.pages)) if (!here.has(id)) delete this.pages[id];
    for (const b of this.shared().L) {
      if (b.construction !== undefined && !this.pages[b.id]) continue; const p = this.page(b), t = this.today.get(b.id), n = t?.ids.size ?? 0, was = p.total; if (this.day < 0) continue;
      p.days.push([n, t?.used ?? 0]); if (p.days.length > BUCH.days) p.days.shift(); p.total += n; p.busy = p.busy.map((x) => Math.round(x * 90) / 100);
      for (const m of BUCH.marks) if (was < m && p.total >= m) p.marks.push([m, d - 1]);
      for (const id of t?.ids ?? []) p.who[id] = (p.who[id] ?? 0) + 1;
      const W = Object.entries(p.who).filter(([id]) => s.agents.get(id)?.alive); if (W.length > BUCH.regulars * 2 || W.length < Object.keys(p.who).length) p.who = Object.fromEntries(W.sort((a, b) => b[1] - a[1]).slice(0, BUCH.regulars * 2));
    }
    this.today.clear(); this.day = d;
  }

  // ------------------------------------------------------------ what it has to tell
  private num(m: string, f: string): number | undefined { const v = (this.s as unknown as Record<string, Record<string, unknown>>)[m]?.[f]; return typeof v === "number" ? v : Array.isArray(v) ? v.length : v instanceof Set || v instanceof Map ? v.size : undefined; }
  /** facts that only this kind of building has */
  private own(b: Building): [string, string | number][] {
    const s = this.s, C = T.count, L: [string, string | number][] = [], job = (j: string) => s.living().filter((a) => a.info.job === j);
    if (CHURCH.has(b.kind)) { const A = s.living().filter((a) => s.age(a) >= 15), p = job("priest")[0]; if (p && b.kind !== "kapelle") L.push([C.priest, p.info.name]); L.push([C.faith, `${Math.round(A.reduce((n, a) => n + a.needs.faith, 0) / Math.max(1, A.length) * 100)} %`]); if (b.kind !== "kapelle") { if (this.weddings) L.push([C.weddings, this.weddings]); if (this.funerals) L.push([C.funerals, this.funerals]); if (s.heilige.saints.length) L.push([C.saints, s.heilige.saints.length]); } }
    if (b.kind === "graveyard") { const D = [...s.agents.values()].filter((a) => !a.alive && a.deathAbs !== undefined).sort((x, y) => y.deathAbs! - x.deathAbs!), old = D.slice().sort((x, y) => (y.deathAbs! - y.birthAbs) - (x.deathAbs! - x.birthAbs))[0]; L.push([C.graves, D.length]); if (D[0]) L.push([C.lastGrave, `${D[0].info.name} (${T.date(Math.floor(D[0].deathAbs! / MINUTES_PER_DAY))})`]); if (old) L.push([C.oldest, `${old.info.name} (${Math.floor((old.deathAbs! - old.birthAbs) / MINUTES_PER_DAY / DAYS_PER_YEAR)})`]); }
    if (SCHOOL.has(b.kind)) { const K = s.living().filter((a) => s.age(a) >= 6 && s.age(a) < 14), t = job("teacher")[0]; if (t) L.push([C.teacher, t.info.name]); L.push([C.pupils, K.length], [C.laws, s.discovered.length]); const best = K.map((a) => ({ a, n: Object.values(a.ideas).filter((i) => i.conf > 0.6).length })).sort((x, y) => y.n - x.n)[0]; if (best?.n) L.push([C.bright, T.knows(best.a.info.name, best.n)]); }
    if (b.kind === "well") { const w = s.buildings.filter((x) => x.kind === "well" && x.construction === undefined), homes = s.buildings.filter((x) => x.kind === "house" && x.construction === undefined && w.reduce((m, q) => (Math.hypot(q.x - x.x, q.y - x.y) < Math.hypot(m.x - x.x, m.y - x.y) ? q : m), b) === b), f = s.wasser.foul; L.push([C.water, T.water[f < 0.2 ? 0 : f < 0.45 ? 1 : 2]!], [C.homes, homes.length], [C.served, homes.reduce((n, x) => n + (x.residents?.length ?? 0), 0)]); }
    if (b.kind === "farm") { // herd and fields already stand in the panel
      const H = s.economy.harvests.filter((h) => h.korn > 0), best = H.slice().sort((x, y) => y.korn - x.korn)[0]; if (H.length) L.push([C.harvest, T.harvest(H.at(-1)!.korn, H.at(-1)!.year)]); if (best && best !== H.at(-1)) L.push([C.best, T.harvest(best.korn, best.year)]);
    }
    if (b.kind === "kornhaus") L.push([C.reserve, T.days(Math.round(s.food / Math.max(1, s.living().length)))]);
    if (b.kind === "tavern") { L.push([C.lodgers, s.living().filter((a) => a.info.homeId === b.id).length]); const k = job("innkeeper")[0]; if (k) L.push([C.keeper, k.info.name]); }
    if (b.kind === "market") { const c = s.entw.save().stats; if (c.besuch_haendler ?? c["besuch:haendler"]) L.push([C.caravansCame, Math.round(c["besuch:haendler"] ?? 0)]); if (c.verkauf_taler) L.push([C.trade, Math.round(c.verkauf_taler)]); if (s.stadtleben.markets) L.push([C.marketDays, s.stadtleben.markets]); }
    if (b.kind === "rathaus") { const e = s.entw.stadt, m = e?.mayor ? s.agents.get(e.mayor) : undefined; if (m?.alive) L.push([C.mayor, m.info.name]); L.push([C.treasury, Math.round(s.treasury)], [C.motions, Math.round(s.entw.save().stats.motions ?? 0)], [C.works, Object.values(s.entw.built).filter((n) => n > 0).length]); }
    if (b.kind === "altar") { const c = s.wesen.save().cnt; L.push([C.wishes, c.visits ?? 0], [C.wonders, (c.kleine_wunder ?? 0) + (c.grosse_wunder ?? 0)]); }
    if (b.kind === "kollegium") { const c = s.gilden.save().cnt; L.push([C.spells, c.zauber_versuch ?? 0], [C.spellsOk, c.zauber_ok ?? 0]); }
    if (b.kind === "smithy" && s.smithy.stats.repairs) L.push([C.mended, Math.round(s.smithy.stats.repairs)]);
    if (b.kind === "kiln" && s.smithy.stats.burns) L.push([C.burns, Math.round(s.smithy.stats.burns)]);
    if (b.kind === "mine" && s.smithy.stats.accidents) L.push([C.accidents, Math.round(s.smithy.stats.accidents)]);
    return L;
  }
  story(id: string): BuildingStory | undefined {
    const s = this.s, b = s.bById.get(id); if (!b || b.kind === "house" || b.kind === "baustelle" || b.construction !== undefined) return undefined;
    const d = s.dayAbs(), p = this.page(b), E = s.economy, t = this.today.get(id), facts: BuildingStory["facts"] = [], goods: BuildingStory["goods"] = [], feats: BuildingStory["feats"] = [], n0 = (x: number) => Math.round(x);
    const since = p.since; if (since !== undefined) facts.push([T.age, since <= 1 ? T.founding(T.span(d)) : `${T.span(d - since)} (${T.date(since)})`]); else facts.push([T.age, T.unknown]);
    if (b.ausbau) facts.push([T.stage, String(b.ausbau)]);
    const staff = s.living().filter((a) => a.workId === id && s.age(a) >= 14 && (!SCHOOL.has(b.kind) || a.info.job === "teacher" || a.info.job === "scholar")), own = this.own(b); if (staff.length && !(staff.length === 1 && own.some(([, v]) => v === staff[0]!.info.name))) facts.push([T.staff(staff.length), T.names(staff.slice(0, BUCH.names).map((a) => a.info.name), staff.length - BUCH.names)]);
    for (const [k, v] of own) facts.push([k, typeof v === "number" ? T.num(v) : v]);
    const M = MAKES[b.kind] ?? []; for (const [g, src] of M) { const made = src.reduce((n, q) => n + (E.stats[`prod:${g}:${q}`] ?? 0), 0), have = (E.stock() as Record<string, number>)[g] ?? 0; if (made >= 1 || have >= 1) goods.push({ name: T.goods[g] ?? goodName(g), have: n0(have), made: n0(made), ...(Object.keys(E.prodY).length ? { day: n0((E.prodY as Record<string, number>)[g] ?? 0) } : {}) }); }
    for (const g of KEEPS[b.kind] ?? []) { const have = (E.stock() as Record<string, number>)[g] ?? 0; if (have >= 1) goods.push({ name: T.goods[g] ?? goodName(g), have: n0(have) }); }
    for (const [m, f, l] of COUNT[b.kind] ?? []) { const v = this.num(m, f); if (v !== undefined && v >= 0.5) feats.push([T.count[l], T.num(n0(v))]); }
    const D = p.days, avg = D.length ? D.reduce((n, x) => n + x[0], 0) / D.length : 0, hours = D.length ? D.reduce((n, x) => n + x[1], 0) / D.length / 60 : 0, top = Math.max(...p.busy);
    const use: BuildingStory["use"] = { today: t?.ids.size ?? 0, avg: Math.round(avg * 10) / 10, hours: Math.round(hours * 10) / 10, total: p.total + (t?.ids.size ?? 0), days: D.map((x) => x[0]), ...(top > 0 ? { busy: p.busy.indexOf(top) } : {}), ...(p.peak > 1 ? { peak: p.peak, peakDay: T.date(p.peakDay) } : {}), ...(since === undefined || since < this.from ? { from: T.date(Math.max(0, this.from)) } : {}) };
    const regulars = Object.entries(p.who).filter(([a, n]) => n >= 3 && s.agents.get(a)?.alive && s.agents.get(a)!.workId !== id).sort((x, y) => y[1] - x[1]).slice(0, BUCH.names).map(([a, n]) => ({ id: a, name: s.agents.get(a)!.info.name, n }));
    const mark = p.marks.at(-1); if (mark) feats.push([T.visitor(T.num(mark[0])), T.date(mark[1])]);
    const told = b.name.length > 4 ? s.chronicle.filter((c) => c.text.includes(b.name)).slice(-BUCH.names).reverse().map((c) => ({ when: T.on(c.year, c.day), text: c.text })) : [];
    return { facts, use, regulars, goods, feats, told, words: T.words };
  }
}
