// Headless smoke checks for the god-mode pairs (every negative event has a positive counterpart)
// and for dreams (a sleeper may dream in the night). Run: THECITY_LANG=en bun run tools/god-pair-check.ts
import { Sim } from "../server/sim.ts";

const s = new Sim();
s.initFresh();
let clock = 1_700_000_000_000;
Date.now = () => clock;
const advance = (min: number) => { for (let t = 0; t < min; t += 6) { clock += 1000; s.advance(6, clock); s.outbox.length = 0; } };
advance(1440 * 2); // two village days for the first tasks/fields to settle

let fails = 0;
const ok = (cond: boolean, msg: string) => { if (!cond) { fails++; console.log("  FAIL:", msg); } else console.log("  ok:", msg); };
const g = (ev: string) => s.god(ev as Parameters<Sim["god"]>[0]);
const econStats = (s.economy as unknown as { stats: Record<string, number> }).stats;
const drama = s.drama as unknown as {
  stats: Record<string, number>; burned: Record<string, unknown>; secrets: unknown[]; feuds: Record<string, unknown>;
  wolvesUntil: number; millBrokenUntil: number; lordAngry: boolean; preacher?: unknown; missing?: unknown;
};

// --- nature pairs
g("harvest_fail");
ok((econStats.blights ?? 0) > 0, "harvest_fail hits the crops/stores");
g("harvest_bless");
ok((econStats.blessings ?? 0) > 0, "harvest_bless blesses the fields");

g("storm");
ok(s.stormUntil > s.T, "storm starts");
g("fair_weather");
ok(s.stormUntil === 0, "fair_weather clears the storm");

g("plague");
ok(s.plagueUntil > s.T && s.krank.serious().length > 0, "plague starts, even in a young village"); // god mode is exempt from the gates
g("healing");
ok(s.plagueUntil === 0 && !s.krank.patients().length, "healing cures everybody");

g("frost"); ok(!!s.jahr.frost, "frost begins"); g("thaw"); ok(!s.jahr.frost, "thaw ends it");
g("drought"); ok(s.jahr.growth() < 1, "drought slows the crops"); g("rain"); ok(s.jahr.growth() === 1, "rain ends it");
g("robbers"); ok(!!s.ordnung.band, "robbers settle by the road"); g("robbers_gone"); ok(!s.ordnung.band, "safe roads again");

// --- town and table: [Election] [Water] [Table] [Wild]
const head = () => s.wahl.who(); g("scandal"); const low = head() ? s.drama.repOf(head()!) : 0; g("trusted"); ok(!head() || s.drama.repOf(head()!) > low, "a trusted head makes up for a scandal");
g("foul_water"); ok(s.wasser.foul > 0.8, "the water goes foul"); g("clean_spring"); ok(s.wasser.foul === 0, "a clear spring cleans it");
g("sour_beer"); ok(s.kueche.sour > 0, "the beer goes sour"); g("good_brew"); ok(s.kueche.sour === 0 && s.economy.stock().bier > 10, "a good brew fills the barrels");
const ripe = () => (s.economy as unknown as { plots: { q: number }[] }).plots.reduce((n, p) => n + p.q, 0), q0 = ripe(); g("boars"); ok(ripe() <= q0, "boar in the fields"); s.wild.n.deer = 0; g("game_returns"); ok(s.wild.n.deer > 10, "the game returns");

// --- young and old roads: [Youth] [Petitions] [Town] [War]
g("runaway"); ok(Object.values(s.jugend.away).some((o) => o.kind === "run"), "a child runs away"); g("homecoming"); ok(!Object.keys(s.jugend.away).length, "homecoming brings everybody back");
g("grave_matter"); ok(!s.bitten.open.length, "no petition while petitions are off"); s.bitten.enable(true); for (let i = 0; i < 5 && !s.bitten.open.length; i++) g("grave_matter"); ok(s.bitten.open.length > 0, "a grave petition comes once they are on"); g("comfort"); s.bitten.enable(false); ok(!s.bitten.open.length, "comfort runs, and off means off");
g("unrest"); const u0 = s.stadtleben.unrest; g("great_market"); ok(s.stadtleben.unrest === 0 && u0 >= 0, "a great market calms the streets");
g("war"); ok(!!s.krieg.war, "war among neighbours"); g("peace"); ok(!s.krieg.war, "peace ends it");

// --- ships, shafts and letters: [Harbour] [Deep mine] [Lending] [Printing] [Daughter village]; this village has none of them yet, so both sides only make news or bring a gift
const T0 = (f: () => number, ev: string, why: string) => { const b = f(); g(ev); ok(f() > b, why); }, coins = () => s.treasury, news = () => s.chronicle[s.chronicle.length - 1]?.id ?? 0;
T0(news, "shipwreck", "a wreck makes news even without a harbour"); T0(coins, "rich_voyage", "a rich voyage brings coins");
T0(news, "cave_in", "the ground sinks"); T0(coins, "rich_vein", "a nugget brings coins");
for (const ev of ["bank_run", "debt_relief", "banned_book", "good_read", "hungry_daughter", "daughter_feast"]) T0(news, ev, `${ev} is told in the chronicle`);

// --- strangers, rivals and night: [Newcomers] [Rival town] [Great works] [School of thought] [Medicine] [After dark]
for (const ev of ["prejudice", "welcome_feast", "sabotage", "fair_play", "scaffold_falls", "heresy", "great_debate", "quack", "wonder_doctor", "burglary", "quiet_night", "mad_dog", "litter", "old_curse", "golden_find", "cutpurses", "fair_days", "explosion", "breakthrough", "false_relic", "saints_day", "dam_break", "full_ponds", "vinegar", "grand_vintage", "lost_mail", "good_news", "thin_ice", "first_snow", "false_prophet", "star_shower", "museum_theft", "great_exhibition", "spring_dries", "spring_gushes", "band_splits", "grand_concert", "moths", "new_fashion", "slugs", "blossom_year", "mountain_fog", "mountain_rescue", "false_suspicion", "riddle_solved", "coffee_ban", "grandmaster", "faked_results", "proof_found", "wrong_forecast", "perfect_forecast", "highwaymen", "noble_guest", "gold_swindler", "grand_fireworks", "scandal_portrait", "masterpiece", "boiler_bursts", "steam_holiday", "frame_falls", "helping_hands", "crew_asleep", "crew_heroes", "falcon_lost", "falcon_queen", "derailment", "royal_train", "gas_leak", "balloon_day", "stage_flop", "standing_ovation", "cashbox_empty", "golden_year", "garbled_telegram", "good_wire", "ghost_picture", "picture_day", "match_brawl", "cup_win", "bed_bugs", "famous_guest", "lion_loose", "grand_gala", "lost_on_trip", "great_find", "angry_swarm", "honey_year", "lantern_fire", "night_of_wishes", "bike_crash", "record_ride", "zoo_escape", "zoo_birth", "blackout", "festival_of_lights", "wrong_mushroom", "mushroom_year", "spoiled_cellar", "golden_wheel", "teachers_quarrel", "bright_evening", "beaver_flood", "beaver_family", "green_batch", "rose_soap", "weak_brine", "white_gold", "rag_thieves", "fine_paper", "cracked_bell", "bell_rings", "insulted_guest", "toy_day", "overheard_call", "far_call", "film_fire", "box_office_hit", "tram_crash", "free_rides", "roof_leak", "mended_roofs", "night_raid", "giant_pumpkin", "lost_heirloom", "attic_treasure", "bad_haircut", "new_hairdo", "false_report", "golden_hour", "car_in_pond", "grand_tour", "broken_chair", "new_furniture", "river_rescue", "perfect_dive", "ice_melts", "ice_cream_day", "camp_storm", "campfire_night", "wrong_tooth", "golden_smile", "crash_landing", "loop_flight", "branch_breaks", "secret_club", "prank_too_far", "lantern_parade", "scandal_novel", "reading_fever", "cake_collapses", "cake_for_all", "boat_tips", "park_concert", "wheel_stops", "night_of_lights", "tunnel_caves_in", "bridge_day", "red_sock", "soap_day", "kite_in_tower", "good_wind", "brush_stuck", "lucky_button", "fly_on_lens", "new_star", "lift_stops", "sale_day", "lamp_out", "bright_lamp"]) T0(news, ev, `${ev} is told in the chronicle`);
T0(coins, "masterstroke", "a chest in the old foundations"); ok(!s.heiler.quack && s.fremde.accept > 0.4, "the good ones undo the bad ones");

// --- fate pairs
{ const fights = s.feuerwehr.fights; s.feuerwehr.fights = () => false; g("fire"); s.feuerwehr.fights = fights; } // the crew may save it: tools/fire-crew-check.ts
ok(Object.keys(drama.burned).length > 0, "fire burns a house");
g("house_rebuilt");
ok(Object.keys(drama.burned).length === 0, "house_rebuilt rebuilds the burnt house(s)");

g("flood");
ok(drama.millBrokenUntil > s.T, "flood damages the mill");
g("flood_silt");
ok(drama.millBrokenUntil === 0, "flood_silt repairs the mill and enriches the fields");

g("wolves");
ok(drama.wolvesUntil > s.T, "wolves arrive");
const hunts1 = drama.stats.hunt_blessed ?? 0;
g("good_hunt");
ok(drama.wolvesUntil === 0, "good_hunt drives the wolves off");
ok((drama.stats.hunt_blessed ?? 0) === hunts1 + 1, "good_hunt counts a blessed hunt");

g("missing_child");
if (drama.missing) {
  const found0 = drama.stats.found ?? 0;
  g("child_found");
  ok(!drama.missing, "child_found brings the missing child home");
  ok((drama.stats.found ?? 0) === found0 + 1, "child_found counts the rescue");
} else console.log("  skip: missing_child did not start");

let attempts = 0;
while (!drama.secrets.length && attempts++ < 10) g("theft");
const secrets0 = drama.secrets.length;
if (secrets0) {
  g("thief_repents");
  ok(drama.secrets.length < secrets0, "thief_repents clears a theft secret");
} else console.log("  skip: no theft secret created");

g("tax_collector");
g("tax_relief");
ok(drama.lordAngry === false, "tax_relief clears the lord's anger");

g("preacher");
if (drama.preacher) {
  g("unity_sermon");
  ok(!drama.preacher, "unity_sermon sends the preacher away in peace");
} else console.log("  skip: no preacher came");

g("inheritance");
g("inheritance_settled");
g("gilde_frieden");
ok(true, "inheritance_settled / gilde_frieden run");

// --- money pairs
const geld = (s as unknown as { geld: { lord: { due?: unknown } } }).geld;
g("geld_zins");
ok(!!geld.lord.due, "geld_zins demands the debt");
g("geld_erlass");
ok(!geld.lord.due, "geld_erlass remits the debt");
g("geld_schaden");
g("geld_reparatur");
ok(true, "geld_reparatur runs");

// --- dreams: heads for sleep roll once per night, some villagers remember a dream
advance(1440 * 14);
let rolls = 0, dreamers = 0;
for (const a of s.living()) {
  if ((a.dreamNight ?? -1) >= 0) rolls++;
  if (a.memories.some((m) => /dreamed|träumte|Śniło|Sen o/.test(m))) dreamers++;
}
console.log(JSON.stringify({ test: "dreams", rolls, dreamers, total: s.living().length }));
ok(rolls > 0, "sleepers roll for dreams");
ok(dreamers > 0, "some villagers remember a dream");

console.log(fails ? `FAILED ${fails}` : "ALL OK");
if (fails) process.exit(1);
