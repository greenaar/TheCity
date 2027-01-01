// [Drama] client side of server/drama.ts: god buttons for the new events, "repute & feuds" in the agent panel,
// "village ordinance" (treasury, levy, rules, projects) in the dashboard. Pure DOM helpers; ui3d.ts calls them.
import type { AgentDetail, GodEvent, VillageView } from "../shared/protocol.ts";
import { LANG, LOCALE } from "../shared/i18n.ts";
import { T } from "./text/drama.ts";

export const GOD_DRAMA: { ev: GodEvent; label: string; tip: string }[] = (["fire", "house_rebuilt", "flood", "flood_silt", "wolves", "good_hunt", "missing_child", "child_found", "tax_collector", "tax_relief", "preacher", "unity_sermon", "inheritance", "inheritance_settled", "theft", "thief_repents", "frost", "thaw", "drought", "rain", "robbers", "robbers_gone", "boat_accident", "big_catch", "blight", "fruit_year", "scandal", "trusted", "foul_water", "clean_spring", "sour_beer", "good_brew", "boars", "game_returns", "runaway", "homecoming", "unrest", "great_market", "war", "peace", "shipwreck", "rich_voyage", "cave_in", "rich_vein", "bank_run", "debt_relief", "banned_book", "good_read", "hungry_daughter", "daughter_feast", "prejudice", "welcome_feast", "sabotage", "fair_play", "scaffold_falls", "masterstroke", "heresy", "great_debate", "quack", "wonder_doctor", "burglary", "quiet_night", "mad_dog", "litter", "old_curse", "golden_find", "cutpurses", "fair_days", "explosion", "breakthrough", "false_relic", "saints_day", "dam_break", "full_ponds", "vinegar", "grand_vintage", "lost_mail", "good_news", "thin_ice", "first_snow", "false_prophet", "star_shower", "museum_theft", "great_exhibition", "spring_dries", "spring_gushes", "band_splits", "grand_concert", "moths", "new_fashion", "slugs", "blossom_year", "mountain_fog", "mountain_rescue", "false_suspicion", "riddle_solved", "coffee_ban", "grandmaster", "faked_results", "proof_found", "wrong_forecast", "perfect_forecast", "highwaymen", "noble_guest", "gold_swindler", "grand_fireworks", "scandal_portrait", "masterpiece", "boiler_bursts", "steam_holiday", "frame_falls", "helping_hands", "crew_asleep", "crew_heroes", "falcon_lost", "falcon_queen", "derailment", "royal_train", "gas_leak", "balloon_day", "stage_flop", "standing_ovation", "cashbox_empty", "golden_year", "garbled_telegram", "good_wire", "ghost_picture", "picture_day", "match_brawl", "cup_win", "bed_bugs", "famous_guest", "lion_loose", "grand_gala", "lost_on_trip", "great_find", "angry_swarm", "honey_year", "lantern_fire", "night_of_wishes", "bike_crash", "record_ride", "zoo_escape", "zoo_birth", "blackout", "festival_of_lights", "wrong_mushroom", "mushroom_year", "spoiled_cellar", "golden_wheel", "teachers_quarrel", "bright_evening", "beaver_flood", "beaver_family", "green_batch", "rose_soap", "weak_brine", "white_gold", "rag_thieves", "fine_paper", "cracked_bell", "bell_rings", "insulted_guest", "toy_day", "overheard_call", "far_call", "film_fire", "box_office_hit", "tram_crash", "free_rides", "roof_leak", "mended_roofs", "night_raid", "giant_pumpkin", "lost_heirloom", "attic_treasure", "bad_haircut", "new_hairdo", "false_report", "golden_hour", "car_in_pond", "grand_tour", "broken_chair", "new_furniture", "river_rescue", "perfect_dive", "ice_melts", "ice_cream_day", "camp_storm", "campfire_night", "wrong_tooth", "golden_smile", "crash_landing", "loop_flight", "branch_breaks", "secret_club", "prank_too_far", "lantern_parade", "scandal_novel", "reading_fever", "cake_collapses", "cake_for_all", "boat_tips", "park_concert", "wheel_stops", "night_of_lights", "gondola_stops", "summit_day", "loaves_mixed", "cake_day", "bought_fish", "fishing_contest", "clock_wrong", "gift_hour", "vine_takes_over", "night_bloom", "false_headline", "exclusive", "steamer_aground", "moonlight_trip", "wrong_elder", "scarecrow_day", "cart_rolls", "free_ice", "wrong_patient", "all_healthy", "wrong_culprit", "case_closed", "snow_slide", "ski_cup", "capsule_stuck", "express_day", "vat_overflows", "chocolate_day", "capsule_lost", "capsule_open", "one_umbrella", "lost_found", "runaway_cart", "cart_race", "nest_on_chimney", "stork_luck", "pipe_bursts", "free_water", "wrong_face", "fountain_day", "lost_in_maze", "maze_prize", "one_too_few", "nursery_song", "raft_breaks", "raft_race", "wrong_letter", "pen_friend", "lamp_out", "bright_lamp", "lift_stops", "sale_day", "fly_on_lens", "new_star", "brush_stuck", "lucky_button", "kite_in_tower", "good_wind", "red_sock", "soap_day", "tunnel_caves_in", "bridge_day", "grave_matter", "comfort", "wall_falls", "many_hands", "house_stuck", "moving_day", "pond_leaks", "good_earth", "own_door", "good_find", "poachers", "rare_bloom", "express_stuck", "relay_day", "sandstorm", "lost_city", "camels_loose", "great_caravan", "spring_tide", "whales_come", "rocks_fall", "eagle_year", "horse_bolts", "wild_herd", "grass_fire", "green_flush", "pig_eats", "black_gold", "caterpillar_year", "berry_year", "ducks_away", "duck_race", "two_maps", "new_map", "echo_answers", "open_air", "wrong_garden", "big_dig", "traders", "council"] as const).map((ev) => ({ ev, ...T.god[ev] }));

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
const STAGE_COLORS = ["#e0c070", "#e09050", "#e06a5a", "#c05050"];
const STAGE_COL: Record<string, string> = Object.fromEntries(T.stages.map((n, i) => [n, STAGE_COLORS[i]!]));

/** "repute in the village" bar + open feuds + notes (appended to the beliefs section of the agent panel) */
export function rufHtml(d: AgentDetail): string {
  if (d.ruf === undefined) return "";
  const v = d.ruf, p = Math.round(Math.abs(v) * 50), left = v < 0 ? 50 - p : 50;
  const wi = v > 0.5 ? 0 : v > 0.15 ? 1 : v < -0.5 ? 2 : v < -0.15 ? 3 : 4;
  const word = T.rufWords[wi]!;
  let h = `<div class="dramaRuf"><div class="bar" title="${T.reputeTitle(v.toFixed(2), word)}"><span class="bl">${T.repute}</span><span class="bt bi"><span class="bf" style="left:${left}%;width:${p}%;background:${v >= 0 ? "#f0c838" : "#b06060"}"></span></span></div>`;
  const notes = [wi !== 4 ? word : "", ...(d.standing ?? [])].filter(Boolean);
  if (notes.length) h += `<div class="dramaNotes">${notes.map((n) => `<span class="tag">${esc(n)}</span>`).join("")}</div>`;
  if (d.feuds?.length) h += `<ul class="list dramaFeuds">${d.feuds.map((f) => `<li><span class="dot" style="background:${STAGE_COL[f.stage] ?? "#e09050"}"></span><a data-agent="${f.id}">${esc(f.name)}</a> <span class="dim">${esc(f.stage)}</span></li>`).join("")}</ul>`;
  return h + "</div>";
}

/** "village ordinance" box in the dashboard (created on demand before #dashFoot) */
export function drawDorfordnung(dash: HTMLElement, v: VillageView | undefined) {
  let box = dash.querySelector<HTMLElement>("#dashDorf");
  if (!v) { if (box) box.style.display = "none"; return; }
  if (!box) {
    box = document.createElement("div");
    box.id = "dashDorf";
    dash.insertBefore(box, dash.querySelector("#dashFoot"));
  }
  box.style.display = "";
  const pct = (x: number) => `${(x * 100).toLocaleString(LOCALE[LANG])} %`;
  const tension = T.tension[v.tension > 0.66 ? 0 : v.tension > 0.4 ? 1 : 2]!;
  const rows: [string, string][] = [
    [T.treasury, T.coins(v.treasury)],
    [T.weeklyTax, v.tax ? T.taxLine(pct(v.tax)) : T.none],
    [T.strangers, v.strangers ? T.strangersOk : T.strangersNo],
    [T.poorRelief, v.poorRelief ? T.poorReliefOn : T.none],
    [T.landlord, v.refuseTax ? T.taxRefused : T.taxPaid],
    [T.priest, v.priest ?? T.vacancy],
    [T.feuds, String(v.feuds)],
    [T.fate, T.mood(tension, Math.round(v.tension * 100))],
  ];
  const proj = v.projects.map((p) => `<span class="tag">${esc(p.name)} ${Math.round(p.progress * 100)} %</span>`).join("") + v.built.map((b) => `<span class="tag done">${esc(b)} ✓</span>`).join("");
  box.innerHTML = `<div class="dd">${T.dashHead} <span class="dim">${T.dashHeadNote}</span></div>` +
    `<div class="dgrid">${rows.map(([k, x]) => `<span class="k">${k}</span><span>${esc(x)}</span>`).join("")}</div>` +
    (proj ? `<div class="dproj"><span class="k">${T.projects}</span> ${proj}</div>` : "");
}
