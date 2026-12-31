# Houses: individual houses & renovations by the residents

Modules: `server/houses.ts` (class `Houses`, `sim.houses`), `client/three/models/house.ts` (3D house), `client/houses.ts` (panel “House History”).

## Individual houses (client)
Every dwelling is built deterministically from `b.id + b.name` (seed) and the wealth class `look.tier` (0 poor … 3 wealthy):
- **Roof shape**: gable roof, hip roof, half-hip roof, lean-to roof (with an extension at the back), weighted by wealth (poor: gable/lean-to, rich: hip/half-hip). Roofs are a separate, closed roof body (few triangles) with a snow variant.
- **Material**: straw/thatch (tier 0), brick in 6 red/brown shades, slate. Level 1 is wood and thatch, level 2 stone walls below and wooden shingles, levels 3 and 4 stone and clay tile.
- **Walls**: half-timbered patterns “man”, St. Andrew's cross, closely set studs, or plaster (clay, lime, colored plaster); stone ground floor for the wealthy; dark red/blue timber framing for the rich.
- 1–2 stories (some with jettying), dormers (tier ≥ 1), chimney position (left/right/middle/two), number of windows per side, door color, shutters (color changes with every coat of paint).
- **Extensions** (from `look.annex`): shed and stable with a lean-to roof, masonry extension with its own gable roof (on the sides), woodpile at the back wall, bake oven in the yard (with smoke).
- **Yard**: fence (pickets, wattle fence, low stone wall), bench, barrel, vegetable garden, flower bed, fruit tree, own well; the parts lie at ground height.
- **Condition** `look.condition` 0..1: plaster, timber framing, shutters and roof become grayer/darker, from ~0.6 moss on the roof, below 0.42 a shutter hangs crooked, below 0.38 tiles are missing.
- **Decoration**: guild sign on the bracket (horseshoe, pretzel, tavern sign, herb bundle, spindle, antlers, mill wheel, scales, crossed axes, book), mourning crape (black ribbons over the door, crape over the windows), wedding/christening wreath, garlands with pennants, ladder and bucket during construction work (`look.work`).

**Triangles** (geometry of all buildings, measured with `scratchpad/haeuser/tris.ts`, without snow):
| | Houses total | Avg. per house | Meshes houses |
|---|---|---|---|
| before (old houses, 22) | 150 780 | 6 854 | 242 |
| new, live state without changes (22) | 106 372 | 4 835 | 252 |
| new, after 120 days of renovations (23) | 122 300 | 5 317 | 270 |
| new, extreme case (every house with everything) | 207 174 | 9 008 | 322 |
All parts go through the existing `Kit` (one mesh per material, shared materials, no new materials).

## Renovations (server, `server/houses.ts`)
- On loading, every house gets a `look` (old saves: wealth from the household's fortune, year of construction for `bL*` houses from the topping-out entry in the chronicle, initial condition 0.3–1).
- **Decay** daily 0.0011 (≈ 0.4/year), ×1.5 poor (<60 coins), ×1.4 only elderly, ×1.3 depressed, ×2.2 empty, ×1.4 winter, ×2 storm, stone ×0.8, straw ×1.15. At 0.5 and 0.3 chronicle (“moss …”, “visibly falling into disrepair”).
- **Decision** every 20–34 days per household (the wealthiest adult): Jeff via `AIBrain.chooseLater` (own `lifeBudget`, only up to speed 60), otherwise a rule. Options depending on situation and money (reserve 25 coins): repair (6–36 d), paint (12), flower boxes (5), guild sign (15 + 1 iron), woodpile (6) → shed (40) → bake oven (35) → stable (65) → extension (110), second story (170), brick roof instead of straw (80), yard (garden/fruit tree/flower bed/bench 4, well 45), or nothing. Rule: “nothing” weight 3 (×2 depressed, ×1.6 only elderly); below condition 0.5, repair first.
- **Construction work** takes 1–5 days; in the late afternoon (15–18:30 h) a free adult of the household is visibly sent to the house (“paints the shutters”, “hammers away at the new story” …).
- **Own hands or a tradesperson** (`server/handwerk.ts`, docs/land.md 111): a repair by the residents can fail; carpenters, roofers and masons can be hired. No vote is needed for one's own house.
- **Money/material**: The household pays; 35 % goes to a woodcutter, part to the smith. Nails/iron come from `sim.smithy.take("naegel"|"eisen", n)` (repair 30, shed 40, stable 60, extension 90, story 120, brick roof 60 nails), otherwise they cost 0.1 coins per nail extra.
- **Temporary decoration**: mourning crape 21–35 days after a death in the household, wedding wreath 10 days, christening wreath 12 days, garlands 3 days at festivals (detected by the chronicle entry of a festival, probability by mood and wealth).
- **Neighbors** (up to 3 houses within a radius of 8 tiles) react to anything notable: envy (poorer, stubborn, little conscience → annoyance, relationship −, `life.envy` +, occasionally chronicle “whispers about the spruced-up house”) or admiration (joy, relationship +; half want to follow suit → next decision earlier and with pressure).
- **Chronicle** only via `story()`: categories `haus:` (only notable things, at most every 4 days), `trauerflor:`, `hauskranz:`, `verfall:`, `hausneid:`, `girlanden`. Everything lands in the house's log (`look.log`, last 8). The village messenger picks up the entries like all chronicle entries (no special treatment).

### Tuning (offline, 120 days from live state, without AI, 2 seeds)
| | Seed 1 | Seed 2 |
|---|---|---|
| Decisions / of which “nothing” | 113 / 59 | 118 / 68 |
| completed jobs | 53 (repair 11, extension 13, paint 8, yard 7, sign 6, flowers 5, roof 2, story 1) | 48 |
| spent | 1 036 coins | 1 101 coins |
| Avg. condition start → end | 0.72 → 0.83 | 0.72 → 0.80 |
| Envy / admiration (before the last toning down) | 44 / 38 | 37 / 39 |
| `houseLook` messages | 292 | 311 |
Afterwards envy was toned down (base 0.25 instead of 0.35) and the chronicle limited to notable things with 4 days' spacing.

## Protocol & live update
- `Building.look?: HouseLook` (additive; saved with the buildings and sent in `init`).
- New message `{ type: "houseLook"; id; look }`: The client replaces only this one house model (`World3D.rebuildBuilding`) and updates the panel. No new `init`.
- `SaveState.houses?` (decision dates, ongoing jobs, counters). Old saves load without either.

## Hook lines in shared files (all marked `[Houses]`)
- `server/sim.ts`: import; `SaveState.houses?`; field `houses`; `houses.onMarry` in `marry`; `houses.step()` in `step`; `houses.daily()` in `daily`; `houses.onBirth` in `birth`; `houses.onDeath` in `die`; `houses.save()`/`houses.load()`.
- `shared/protocol.ts`: `Building.look?`, `HouseLook`, message `houseLook`.
- `client/three/buildings.ts`: houses via `buildHouse` (with ground height `gy`), the rest unchanged via `buildKind`.
- `client/three/scene.ts`: method `rebuildBuilding(b)`.
- `client/main3d.ts`: `case "houseLook"`.
- `client/ui3d.ts`: import `houseHtml`, one line in `updateBuildingPanel`; `client/index3d.html`: `<div id="bHouse">`; `client/style3d.css`: block `#bHouse`.

## Interface to the smithy
Coordinated with `docs/schmiede.md`: `sim.smithy.take("naegel", n)` / `take("eisen", 1)` (iron only if `have("eisen") >= 4`). All defensive with `?.` and try/catch; if the smithy is missing, payment is in coins.

## Known gaps
- If a house burns while it is being rebuilt, `drama3d` still holds references to the old meshes (harmless; during fire/ruin `houses.ts` sends no changes).
- Hanging guild signs stand at right angles to the wall and are only seen as an edge from the front (like real brackets), but look good from an angle.
- Extensions can protrude up to 0.4 tiles beyond the plot on one side (there is always at least 1 tile between houses).
- The wealth class (tier) is only fixed on first loading; wealth does not change the basic style later, only conversions.
- The mourning chronicle entry may fail on the day of death because of `story()`'s daily limit (the crape appears anyway).
- Tested with Jeff: live copy on port 8441 (AI on, no errors) and a direct test (22 households due at once): 6 Jeff questions, all answered (avg. 244 ms), 4× work, 2× “nothing”; the rest fell back to the rule because of the `lifeBudget` (burst 6). In normal operation the dates are spread over 20–34 days.
