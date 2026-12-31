// [Land] client side of server/land.ts: the "Land & food" box in the overview and place marks on the minimap.
import type { BallView, PhotoView, CultureView, DaughterView, LandView, PlaceKind, Stats, TownOut, VillageOut } from "../shared/protocol.ts";
import { T } from "./text/land.ts";
import { photograph } from "./foto.ts"; // [Photographer]

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const COLOR: Record<PlaceKind, string> = {
  fertile: "#e8c860", berries: "#d0506a", mushrooms: "#c89a6a", hunting: "#8a6a3a",
  ore: "#8a90b8", timber: "#4a8a4a", spring: "#9ae0f0", scenic: "#e898d0", // [Finds]
  fishing: "#6ac0e8", clay: "#c07a50", stone: "#b8b8b0", ruins: "#e0d8c8",
};

export function drawLand(dash: HTMLElement, v: LandView | undefined, vs: VillageOut[] = [], st?: Stats) {
  let box = dash.querySelector<HTMLElement>("#dashLand");
  if (!v) { if (box) box.style.display = "none"; return; }
  if (!box) {
    box = document.createElement("div");
    box.id = "dashLand";
    dash.insertBefore(box, dash.querySelector("#dashFoot")); initLandFolds(box);
  }
  box.style.display = "";
  again = () => drawLand(dash, v, vs, st); if (open && performance.now() - asked > 20000) { asked = performance.now(); ask(); }
  const rows: Row[] = [
    ...(v.width ? [["map", T.map, T.mapLine(v.width, v.height ?? 0, v.used ?? 0, v.tamed ?? 0, !!v.full)] as Row, ["explorers", T.explorers, String(v.explorers ?? 0)] as Row] : []), // [Growth]
    ["explored", T.explored, T.exploredLine(Math.round(v.known * 100))],
    ["fields", T.fields, T.fieldsLine(v.fields, v.newFields, v.farmers)],
    ["yield", T.yield, T.yieldLine(Math.round(v.fieldFactor * 100), v.fieldFactor)],
    ["stores", T.stores, T.storesLine(v.reserveDays)],
    ["rations", T.rations, T.rationWords[v.ration === 2 ? 2 : v.ration === 1 ? 1 : 0]!],
  ];
  if (v.clearing) rows.push(["clearing", T.clearing, T.clearingLine(v.clearing.name, v.clearing.done, v.clearing.total)]);
  if (v.grain) rows.push(["grain", T.grain, v.grain]);
  const hv = st?.health, hd = st?.herds, nb = st?.neighbours;
  if (hv) rows.push(["health", T.health, T.healthLine(hv)]); // [Illness]
  if (hd) rows.push(["herds", T.herds, T.herdLine(hd)]); // [Herds]
  if (st?.river) rows.push(["river", T.river, T.riverLine(st.river)]); // [River]
  if (st?.orchard) rows.push(["orchard", T.orchard, T.orchardLine(st.orchard)]); // [Craft]
  if (st?.craft) rows.push(["craft", T.craft, T.craftLine(st.craft)]);
  if (st?.care && (st.care.foster || st.care.frail)) rows.push(["care", T.care, T.careLine(st.care)]); // [Care]
  if (st?.monastery) rows.push(["monastery", T.monastery, T.monasteryLine(st.monastery)]); // [Monastery]
  if (st?.stage) rows.push(["stage", T.stage, T.stageLine(st.stage)]); // [Stage]
  if (st?.election) rows.push(["election", T.election, T.electionLine(st.election)]); // [Election]
  if (st?.water) rows.push(["water", T.water, T.waterLine(st.water)]); // [Water]
  if (st?.kitchen) rows.push(["kitchen", T.kitchen, T.kitchenLine(st.kitchen)]); // [Table]
  if (st?.wild) rows.push(["wild", T.wild, T.wildLine(st.wild)]); // [Wild]
  if (st?.horses?.horses) rows.push(["horses", T.horses, T.horseLine(st.horses)]); // [Horses]
  if (st?.seasons) rows.push(["seasons", T.seasons, T.seasonLine(st.seasons)]); // [Seasons]
  if (st?.order && (st.order.cases || st.order.solved || st.order.band)) rows.push(["order", T.order, T.orderLine(st.order)]); // [Order]
  if (st?.families && (st.families.heirlooms || st.families.best.length)) rows.push(["families", T.families, T.familyLine(st.families.heirlooms, st.families.best)]); // [Generations]
  if (st?.youth) rows.push(["youth", T.youth, T.youthLine(st.youth)]); // [Youth]
  if (st?.start) rows.push(["start", T.start, T.startLine(st.start)]); // [Beginnings]
  if (st?.townLife) rows.push(["townLife", T.townLife, T.townLifeLine(st.townLife)]); // [Town]
  if (st?.war) rows.push(["war", T.war, T.warLine(st.war)]); // [War]
  if (st?.harbour) rows.push(["harbour", T.harbour, T.harbourLine(st.harbour)]); // [Harbour]
  if (st?.deepMine) rows.push(["deepMine", T.deepMine, T.deepMineLine(st.deepMine)]); // [Deep mine]
  if (st?.lending) rows.push(["lending", T.lending, T.lendingLine(st.lending)]); // [Lending]
  if (st?.print) rows.push(["print", T.print, T.printLine(st.print)]); // [Printing]
  if (st?.daughter) rows.push(["daughter", T.daughter, T.daughterLine(st.daughter)]); // [Daughter village]
  if (st?.newcomers) rows.push(["newcomers", T.newcomers, T.newcomersLine(st.newcomers)]); // [Newcomers]
  if (st?.rival) rows.push(["rival", T.rival, T.rivalLine(st.rival)]); // [Rival town]
  if (st?.greatWork) rows.push(["greatWork", T.greatWork, T.greatWorkLine(st.greatWork)]); // [Great works]
  if (st?.thought) rows.push(["thought", T.thought, T.thoughtLine(st.thought)]); // [School of thought]
  if (st?.medicine) rows.push(["medicine", T.medicine, T.medicineLine(st.medicine)]); // [Medicine]
  if (st?.night) rows.push(["night", T.night, T.nightLine(st.night)]); // [After dark]
  if (st?.companions) rows.push(["companions", T.companions, T.companionsLine(st.companions)]); // [Companions]
  if (st?.ruin) rows.push(["ruin", T.ruin, T.ruinLine(st.ruin)]); // [Beneath]
  if (st?.fair) rows.push(["fair", T.fair, T.fairLine(st.fair)]); // [Great fair]
  if (st?.inventors) rows.push(["inventors", T.inventors, T.inventorsLine(st.inventors)]); // [Inventors]
  if (st?.saints) rows.push(["saints", T.saints, T.saintsLine(st.saints)]); // [Saints]
  if (st?.canal) rows.push(["canal", T.canal, T.canalLine(st.canal)]); // [Water works]
  if (st?.cellar) rows.push(["cellar", T.cellar, T.cellarLine(st.cellar)]); // [Cellars]
  if (st?.mail) rows.push(["mail", T.mail, T.mailLine(st.mail)]); // [Post]
  if (st?.winterFun) rows.push(["winterFun", T.winterFun, T.winterLine(st.winterFun)]); // [Winter]
  if (st?.sky) rows.push(["sky", T.sky, T.skyLine(st.sky)]); // [Sky]
  if (st?.museum) rows.push(["museum", T.museum, T.museumLine(st.museum)]); // [Museum]
  if (st?.spring) rows.push(["spring", T.spring, T.springLine(st.spring)]); // [Hot springs]
  if (st?.band) rows.push(["band", T.band, T.bandLine(st.band)]); // [Band]
  if (st?.fashion) rows.push(["fashion", T.fashion, T.fashionLine(st.fashion)]); // [Fashion]
  if (st?.gardens) rows.push(["gardens", T.gardens, T.gardensLine(st.gardens)]); // [Gardens]
  if (st?.hermit) rows.push(["hermit", T.hermit, T.hermitLine(st.hermit)]); // [Hermit]
  if (st?.riddle) rows.push(["riddle", T.riddle, T.riddleLine(st.riddle)]); // [Riddles]
  if (st?.coffee) rows.push(["coffee", T.coffee, T.coffeeLine(st.coffee)]); // [Coffee]
  if (st?.academy) rows.push(["academy", T.academy, T.academyLine(st.academy)]); // [Academy]
  if (st?.forecast) rows.push(["forecast", T.forecast, T.forecastLine(st.forecast)]); // [Weather house]
  if (st?.coach) rows.push(["coach", T.coach, T.coachLine(st.coach)]); // [Coach]
  if (st?.alchemy) rows.push(["alchemy", T.alchemy, T.alchemyLine(st.alchemy)]); // [Alchemy]
  if (st?.studio) rows.push(["studio", T.studio, T.studioLine(st.studio)]); // [Studio]
  if (st?.steam) rows.push(["steam", T.steam, T.steamLine(st.steam)]); // [Steam]
  if (st?.raising) rows.push(["raising", T.raising, T.raisingLine(st.raising)]); // [Raising]
  if (st?.crew) rows.push(["crew", T.crew, T.crewLine(st.crew)]); // [Fire crew]
  if (st?.falconry) rows.push(["falconry", T.falconry, T.falconryLine(st.falconry)]); // [Working animals]
  if (st?.rail) rows.push(["rail", T.rail, T.railLine(st.rail)]); // [Railway]
  if (st?.gas) rows.push(["gas", T.gas, T.gasLine(st.gas)]); // [Gas light]
  if (st?.theatre) rows.push(["theatre", T.theatre, T.theatreLine(st.theatre)]); // [Theatre]
  if (st?.fund) rows.push(["fund", T.fund, T.fundLine(st.fund)]); // [Mutual fund]
  if (st?.wire) rows.push(["wire", T.wire, T.wireLine(st.wire)]); // [Telegraph]
  if (st?.photo) rows.push(["photo", T.photo, T.photoLine(st.photo)]); // [Photographer]
  if (st?.ball) rows.push(["ball", T.ball, T.ballLine(st.ball)]); // [Ball club]
  if (st?.hotel) rows.push(["hotel", T.hotel, T.hotelLine(st.hotel)]); // [Grand hotel]
  if (st?.circus) rows.push(["circus", T.circus, T.circusLine(st.circus)]); // [Circus]
  if (st?.trips) rows.push(["trips", T.trips, T.tripsLine(st.trips)]); // [School trips]
  if (st?.bees) rows.push(["bees", T.bees, T.beesLine(st.bees)]); // [Beekeeper]
  if (st?.nightMarket) rows.push(["nightMarket", T.nightMarket, T.nightMarketLine(st.nightMarket)]); // [Night market]
  if (st?.bikes) rows.push(["bikes", T.bikes, T.bikesLine(st.bikes)]); // [Bicycles]
  if (st?.zoo) rows.push(["zoo", T.zoo, T.zooLine(st.zoo)]); // [Little zoo]
  if (st?.power) rows.push(["power", T.power, T.powerLine(st.power)]); // [Electric light]
  if (st?.mushrooms) rows.push(["mushrooms", T.mushrooms, T.mushroomsLine(st.mushrooms)]); // [Mushrooms]
  if (st?.dairy) rows.push(["dairy", T.dairy, T.dairyLine(st.dairy)]); // [Dairy]
  if (st?.toys) rows.push(["toys", T.toys, T.toysLine(st.toys)]); // [Toys]
  if (st?.phone) rows.push(["phone", T.phone, T.phoneLine(st.phone)]); // [Telephone]
  if (st?.film) rows.push(["film", T.film, T.filmLine(st.film)]); // [Moving pictures]
  if (st?.tram) rows.push(["tram", T.tram, T.tramLine(st.tram)]); // [Tram]
  if (st?.repairs) rows.push(["repairs", T.repairs, T.repairsLine(st.repairs)]); // [Homes]
  if (st?.plots) rows.push(["plots", T.plots, T.plotsLine(st.plots)]); // [Allotments]
  if (st?.flea) rows.push(["flea", T.flea, T.fleaLine(st.flea)]); // [Flea market]
  if (st?.barber) rows.push(["barber", T.barber, T.barberLine(st.barber)]); // [Barber]
  if (st?.radio) rows.push(["radio", T.radio, T.radioLine(st.radio)]); // [Radio]
  if (st?.car) rows.push(["car", T.car, T.carLine(st.car)]); // [Motor car]
  if (st?.furniture) rows.push(["furniture", T.furniture, T.furnitureLine(st.furniture)]); // [Furniture]
  if (st?.swim) rows.push(["swim", T.swim, T.swimLine(st.swim)]); // [Swimming hole]
  if (st?.ice) rows.push(["ice", T.ice, T.iceLine(st.ice)]); // [Ice house]
  if (st?.camp) rows.push(["camp", T.camp, T.campLine(st.camp)]); // [Children's camp]
  if (st?.dentist) rows.push(["dentist", T.dentist, T.dentistLine(st.dentist)]); // [Dentist]
  if (st?.plane) rows.push(["plane", T.plane, T.planeLine(st.plane)]); // [Flying machine]
  if (st?.maturity) rows.push(["maturity", T.maturity, T.maturityLine(st.maturity)]); // [Maturity]
  // [Neighbours] first how far away the discovery is, then the towns
  if (nb && !nb.towns.length) rows.push(["towns", T.towns, T.townsHidden(nb.explored, nb.need)]);
  for (const t of nb?.towns ?? []) rows.push(["towns", t.name, T.town(t)]);
  // [Villages] stage, inhabitants, what they have and what comes next
  for (const h of vs) rows.push(["villages", h.name, T.village(h.village, h.houses, h.people, h.has.map((k) => T.works[k]), h.next ? T.works[h.next] : undefined, h.pct, h.need ?? []) + (h.life ? T.villageLife(h.life) : "")]);
  const places = v.places.map((p) => `<span class="tag" style="border-left:3px solid ${COLOR[p.kind]}">${p.hazard ? "⚠ " : ""}${esc(p.name)}${p.hazard ? ` <span class="dim">– ${esc(p.hazard)}${p.done ? `, ${p.done} %` : ""}</span>` : ""}</span>`).join("");
  box.innerHTML = `<div class="dd">${T.head} <span class="dim">${T.headNote}</span></div>` +
    sections(rows, st) +
    (places ? `<div class="dproj"><span class="k">${T.places}</span> ${places}</div>` : "") + album(st?.photo) + league(st?.ball) + daughter(st?.daughter) + culture(st?.culture);
}

/** [Land tab] one line: its key (the name of the view), its heading, its text */
type Row = [key: string, head: string, text: string];
/** what belongs together; whatever is missing here goes to "village" */
const GROUPS: [keyof typeof T.groups, string[]][] = [
  ["land", ["map", "explorers", "explored", "fields", "yield", "stores", "rations", "clearing", "grain", "herds", "orchard", "river", "wild", "seasons", "deepMine", "canal", "gardens", "forecast", "spring", "bees", "mushrooms", "dairy", "plots", "ice"]],
  ["people", ["repairs", "furniture", "barber", "dentist", "radio", "swim", "camp", "health", "care", "families", "youth", "water", "kitchen", "medicine", "newcomers", "companions", "raising", "crew", "hermit", "townLife", "night", "order", "trips", "toys", "start"]],
  ["work", ["craft", "flea", "lending", "fund", "horses", "coach", "mail", "harbour", "fashion", "cellar", "alchemy", "hotel", "coffee", "falconry"]],
  ["culture", ["monastery", "stage", "fair", "saints", "museum", "band", "winterFun", "sky", "riddle", "ruin", "greatWork", "studio", "theatre", "photo", "ball", "circus", "nightMarket", "zoo", "film"]],
  ["ideas", ["print", "thought", "inventors", "academy", "steam", "rail", "gas", "wire", "bikes", "power", "phone", "tram", "car", "plane"]],
  ["world", ["election", "maturity", "rival", "war", "daughter", "towns", "villages"]],
];
/** what is going on right now: these lines also stand at the top */
const NOW: Record<string, (s: Stats) => unknown> = {
  health: (s) => s.health?.serious || s.health?.quarantine, seasons: (s) => s.seasons?.frost || s.seasons?.drought, stage: (s) => s.stage?.on, fair: (s) => s.fair?.on, war: (s) => s.war?.on, rival: (s) => s.rival?.game, thought: (s) => s.thought?.on, winterFun: (s) => s.winterFun?.market, sky: (s) => s.sky?.now, band: (s) => s.band?.now,
  raising: (s) => s.raising?.on, crew: (s) => s.crew?.now || s.crew?.drill, coach: (s) => s.coach?.town, alchemy: (s) => s.alchemy?.on, forecast: (s) => s.forecast?.bell, theatre: (s) => s.theatre?.on, ball: (s) => s.ball?.match, circus: (s) => s.circus?.x !== undefined, gas: (s) => s.gas?.up, trips: (s) => s.trips?.to || s.trips?.lost, bees: (s) => s.bees?.swarm,
  nightMarket: (s) => s.nightMarket?.on || s.nightMarket?.tonight, bikes: (s) => s.bikes?.race, zoo: (s) => s.zoo?.out || s.zoo?.feed, power: (s) => s.power?.dark || s.power?.fest, mushrooms: (s) => s.mushrooms?.on || s.mushrooms?.soup, dairy: (s) => s.dairy?.bad, toys: (s) => s.toys?.on, phone: (s) => s.phone?.quiet, film: (s) => s.film?.on || s.film?.shut, tram: (s) => s.tram?.shut, repairs: (s) => s.repairs?.leaks, plots: (s) => s.plots?.fair, flea: (s) => s.flea?.on, barber: (s) => s.barber?.oops, radio: (s) => s.radio?.on || s.radio?.panic, car: (s) => s.car?.path || s.car?.pond, swim: (s) => s.swim?.in, ice: (s) => s.ice?.on, camp: (s) => s.camp?.on, plane: (s) => s.plane?.up || s.plane?.wreck,
};
/** which groups are folded; the browser remembers it */
const KEEP = "thecity.land"; let shut: Set<string> | undefined;
const folded = () => { if (!shut) { try { shut = new Set(JSON.parse(localStorage.getItem(KEEP) ?? "[]") as string[]); } catch { shut = new Set(); } } return shut; };
/** [What comes next] the whole list instead of the nearest six; it is only fetched while somebody looks at it */
let ask = () => {}, open = false, whole: { k: string; need: string[] }[] | undefined, asked = 0, again: (() => void) | undefined;
export function initNext(f: () => void) { ask = f; }
export function showNext(all: { k: string; need: string[] }[]) { whole = all; again?.(); }
function initLandFolds(box: HTMLElement) {
  box.addEventListener("click", (e) => { if (!(e.target as HTMLElement).closest("[data-all]")) return; open = !open; asked = 0; if (!open) whole = undefined; again?.(); });
  box.addEventListener("click", (e) => { const h = (e.target as HTMLElement).closest<HTMLElement>("[data-fold]"); if (!h) return; const F = folded(), k = h.dataset.fold!; const now = !F.has(k); if (now) F.add(k); else F.delete(k); h.setAttribute("aria-expanded", String(!now)); (h.nextElementSibling as HTMLElement | null)?.toggleAttribute("hidden", now); try { localStorage.setItem(KEEP, JSON.stringify([...F])); } catch { /* private window */ } });
}
const grid = (R: Row[]) => `<div class="dgrid">${R.map(([, k, x]) => `<span class="k">${esc(k)}</span><span>${esc(x)}</span>`).join("")}</div>`;
function sections(rows: Row[], st: Stats | undefined): string {
  const F = folded(), of = new Map(GROUPS.flatMap(([g, K]) => K.map((k) => [k, g] as const))), part = (g: keyof typeof T.groups, n: number, body: string) => `<section class="lgroup${g === "today" || g === "next" ? " " + g : ""}"><button class="lhead" data-fold="${g}" aria-expanded="${!F.has(g)}">${esc(T.groups[g])}${n ? ` <span class="dim">${n}</span>` : ""}</button><div${F.has(g) ? " hidden" : ""}>${body}</div></section>`;
  const now = st ? rows.filter(([k]) => NOW[k]?.(st)) : [], next = (open && whole) || (st?.upcoming ?? []), more = st?.upcomingMore ?? 0, names = T as unknown as Record<string, unknown>;
  return (now.length ? part("today", 0, grid(now)) : "") + (next.length ? part("next", 0, grid(next.map((n): Row => [n.k, String(names[n.k] ?? n.k), n.need.join(" · ")])) + (more ? `<button class="lall" data-all aria-expanded="${open}">${esc(open ? T.nextLess : T.nextAll(more))}</button>` : "")) : "") + GROUPS.map(([g]) => { const R = rows.filter(([k]) => (of.get(k) ?? "people") === g); return R.length ? part(g, R.length, grid(R)) : ""; }).join("");
}

/** [Photographer] the album, the newest picture first */
function album(v: PhotoView | undefined): string {
  if (!v?.album.length) return ""; return `<div class="legends"><div class="dd">${esc(T.album)}</div><div class="album">${v.album.map((p) => `<figure title="${esc(p.title)}">${photograph(p)}<figcaption>${esc(p.title)}${p.year ? ` <span class="dim">${esc(T.year(p.year))}</span>` : ""}</figcaption></figure>`).join("")}</div></div>`;
}
/** [Ball club] the league table */
function league(v: BallView | undefined): string {
  if (!v || !v.played || v.table.length < 2) return ""; return `<div class="legends"><div class="dd">${esc(T.league)}</div><table class="league">${v.table.map((c, i) => `<tr${c.us ? ' class="us"' : ""}><td>${i + 1}</td><td>${esc(c.name)}</td><td>${c.goals > 0 ? "+" : ""}${c.goals}</td><td>${c.pts}</td></tr>`).join("")}</table></div>`;
}

/** [Daughter village] letters from there, and the way to go and look (tochter.ts) */
function daughter(v: DaughterView | undefined): string {
  if (!v) return ""; return `<div class="legends"><div class="dd">${esc(T.daughter)}: ${esc(v.name)} <button class="visit" data-visit>${T.visit}</button></div>${v.letters.map((l) => `<p>${T.quote[0]}${esc(l.text)}${T.quote[1]} <span class="dim">${esc(T.letter(l))}</span></p>`).join("")}</div>`;
}

/** [Culture] legends (hover: what really happened), songs, customs, sayings */
function culture(c: CultureView | undefined): string {
  if (!c || (!c.legends.length && !c.sayings.length)) return "";
  return `<div class="legends"><div class="dd">${T.legends}</div>${c.legends.map((l) => `<p${l.origin ? ` title="${esc(T.origin(l.origin))}"` : ""}>${T.quote[0]}${esc(l.text)}${T.quote[1]} <span class="dim">${esc(T.legendMeta(l))}</span></p>`).join("")}${c.sayings.length ? `<p class="dim">${T.sayings} ${esc(c.sayings.join(" · "))}</p>` : ""}</div>`;
}

/** small coloured diamonds for discovered places on the minimap */
export function drawPlaceMarks(x: CanvasRenderingContext2D, sx: number, sy: number, v: LandView | undefined) {
  if (!v) return;
  for (const p of v.places) {
    const cx = (p.x + 0.5) * sx, cy = (p.y + 0.5) * sy, r = 3.2;
    x.fillStyle = COLOR[p.kind];
    x.strokeStyle = "rgba(20,20,20,.8)"; x.lineWidth = 1;
    if (p.hazard) { x.strokeStyle = "#ff5030"; x.lineWidth = 1.8; } // [Finds] dangerous
    x.beginPath(); x.moveTo(cx, cy - r); x.lineTo(cx + r, cy); x.lineTo(cx, cy + r); x.lineTo(cx - r, cy); x.closePath();
    x.fill(); x.stroke();
  }
}

/** [Villages] names of the hamlets and villages on the minimap */
export function drawVillages(x: CanvasRenderingContext2D, sx: number, sy: number, vs: VillageOut[] | undefined) {
  if (!vs?.length) return;
  x.save(); x.textAlign = "center"; x.lineJoin = "round";
  for (const h of vs) {
    x.font = `${h.village ? "bold 10px" : "9px"} sans-serif`;
    const cx = Math.max(22, Math.min(x.canvas.width - 22, (h.x + 0.5) * sx)), cy = Math.max(10, (h.y + 0.5) * sy - 5);
    x.strokeStyle = "rgba(20,16,10,.85)"; x.lineWidth = 3; x.strokeText(h.name, cx, cy);
    x.fillStyle = "#fff2cf"; x.fillText(h.name, cx, cy);
  }
  x.restore();
}

/** [Neighbours] signposts at the edge of the minimap */
export function drawTowns(x: CanvasRenderingContext2D, ts: TownOut[] | undefined) {
  if (!ts?.length) return;
  x.save(); x.font = "9px sans-serif"; x.lineJoin = "round"; x.strokeStyle = "rgba(20,16,10,.85)"; x.lineWidth = 3; x.textBaseline = "middle";
  const n = { east: 0, west: 0 };
  for (const t of ts) {
    const east = t.side === "east", y = x.canvas.height * 0.42 + n[t.side]++ * 13, label = east ? `${t.name} →` : `← ${t.name}`;
    x.textAlign = east ? "right" : "left"; const cx = east ? x.canvas.width - 4 : 4;
    x.strokeText(label, cx, y); x.fillStyle = t.stance < -0.4 ? "#ff9a80" : t.pact ? "#b8f0a0" : "#cfe4ff"; x.fillText(label, cx, y);
  }
  x.restore();
}
