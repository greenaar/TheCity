# Drama: Fate, Feuds & Reputation, Theft & Village Court, Village Council, New Priest

Module: `server/drama.ts` (class `Drama`, `sim.drama`). Client: `client/drama.ts`, `client/three/drama3d.ts`.

## What there is

**Fate (event director).** A tension meter (`tension` 0..1) rises by about 0.014 per day while the village is calm, plus a bit for open feuds. After a crisis it falls to 0.05, after medium events by 0.18, after light ones by 0.05. Every 6–11 days (14–20 after crises) fate picks a weighted event. The choice depends on season, state and a minimum gap per type; repeats of the last three events are penalized. Crises (failed harvest, flood, plague) come at the earliest 45 days after the last crisis and only at a tension of 0.4 or more. The plague needs a 70-day gap, lasts only 8–13 days and ends with a thanksgiving service. If the mood is low, festival and merchant caravan become more likely. The events run via timers during the day (fire in the evening, missing child in the afternoon).
- Existing events: failed harvest (the granary saves part of it), stranger, storm, festival, plague, purse.
- New events: **Fire** (a house burns, neighbors form a bucket chain, the family loses 30% of its coins; Jeff decides whether relatives or friends take them in, otherwise they go to the inn; rebuilding after 25–40 days, the treasury pays up to 80). **Wolves** (12–22 days, attacks on woodcutters and scouts, killed sheep, the village council votes on a wolf hunt; the hunt succeeds or fails, the hero gains reputation). **Flood** (spring: stores −20%, mill damaged, farmers lose coins, helpers at the river, shared hardship). **Merchant caravan** (buyers spend coins outside the village, news from abroad, envy on the second day). **Tax collector** (6% of coins, at most 60 per person, plus 10% of the treasury; authority drops, anger; the village council can decide to refuse, then a 50% chance of success, or double the next time). **Itinerant preacher** (a real, temporary resident, 3–5 days; preaches against the priest on two points of faith, shifts the listeners' beliefs, quarrels with the priest and the devout). **Inheritance dispute** (on death: 10% to the treasury, the rest to spouse and children, with no heirs everything to the treasury; siblings fall into a feud with some probability). **Missing child** (search party in the forest, found with relief or an anxious night, very rarely death). **Theft**, **village council** (as god buttons).

**Feuds.** Each pair has a grudge `g`. Quarrels (hooks in `dialogueOutcome` "streit", `hear` dispute, `endConv` discord, council decisions, theft, inheritance) make it grow, depending on stubbornness, anger and affection. Levels: slight (0.18), feud (0.42), scuffle (0.68, in the evening in front of the inn: injury, both lose mood and reputation, witnesses hear of it), village court (0.85 or two brawls: atonement paid to the treasury, peace oath). Reconciliation: time heals; mediation by the priest or mutual friends (Jeff asks the most stubborn one); shared hardship after crises; friendly conversations (`onAmity`).

**Theft and reputation.** The poor, including teenagers from 12, with fewer than 4 coins and hunger or envy are rarely tempted. Jeff decides "Does X resist the temptation?", shaped by the conscience curve `conscienceCurve`; the rule uses a conscience formula as in the purse dilemma. Discovery (25–60%) brings reputation −0.3, a feud with the victim and the village court the next morning. The court consists of the priest, the elders and the most respected. Punishments: penance, pillory or labor service (Jeff chooses for the chair); the 2nd time pillory, the 3rd time a vote on banishment. Undiscovered thieves: suspicion sometimes falls on the wrong people, a confession is possible later. Reputation (−1..1) decays slowly. Someone with a bad reputation is shunned (relationships drop, loneliness rises); a good reputation brings goodwill and weight in the council. Reputation is also gained by returned purses, families taken in, children found, hunting success and mediation. It appears in the persona for Jeff and in the agent panel.

**Village council.** Questions come at the beginning of each season (day 5), if necessary at the midpoint (day 50), and as needed after events: wolf hunt, may the stranger stay, banishment, refusal toward the tax collector, remove the priest. The council meets at most every 6 days and at most three times per season (urgent questions excepted), at 18:00 on the village square. Adults vote: for up to 8 random votes the program asks Jeff (persona and question, mixed 70/30 with the rule), the rest vote according to their beliefs. The decisions change real rules:
- Weekly levy into the **common treasury** (`sim.treasury`): 0 / 0.5 / 1 / 2 / 3% on coins above 30, default 1%.
- Poor relief: weekly up to 6 coins and bread for the poor.
- Strangers allowed: `sim.drama.strangersAllowed()`; if forbidden, strangers move on after 1–2 days.
- Refusal toward the tax collector.
- Building projects from the treasury with real benefits: well (plague subsides faster), granary (less spoilage, failed-harvest reserve), bridge (merchants earn more, caravan more frequent, less flood damage), palisade (fewer wolf attacks).

The chronicle states the result, the vote ratio and the leaders of both camps. Whoever loses with a strong opinion gets angry and may fall out with the leader of the opposing side.

**New priest.** If the priest is older than 62, he asks for a successor with about 1/45 per day. If he dies or the post becomes vacant, a priest from outside arrives after 2–5 days; no villager takes over instead of a farmer, hook in `fillVacancy`. If the post stays vacant for more than 8 days, a new request is made. In case of a scandal (reputation below −0.35) the council can decide on removal. Every new priest has one of five doctrines (strict, mild, enlightened, diligence, poverty), each different from the previous one. Weekly sermons slowly pull the churchgoers toward the doctrine on all five beliefs, and in the young also the core. Old believers over 45 resist for a year and a half and grumble.

**Visible.** A burning house is darkened and gets flickering flames and light, a burned-down house is shown charred; in addition a wolf pack at the edge of the forest (`client/three/drama3d.ts`). Many events send people somewhere (bucket chain, search party, sandbags, market, council assembly, pillory, hunt). God mode now has the groups "Nature & Village" and "Fate". Under the beliefs the agent panel shows reputation, notes (injured, caught stealing) and open feuds. The overview has a box "Village order" (treasury, levy, strangers, poor relief, liege lord, priest, feuds, fate, building projects).

**Chronicle.** Rare, important things go through `addChron`: start of an event, council decisions, court verdicts, new priest, inheritance dispute, hunt result. Everything that can repeat goes through `story()` with a stable category prefix and thus through the novelty filter: `fehde:`, `handgemenge:`, `versoehnung:`, `diebstahl:`, `gestaendnis:`, `aufnahme:`, `wiederaufbau:`, `wolfsangriff:`, `schafe`, `woelfe_weg`, `wolfsjagd`, `suchnacht:`, `kraenkung:`, `pranger:`, `murren:`, `prediger:`, `abgabe`, `armen`, `bau`, `neid:`, `erbe:`, `grenzstreit`.

## Quarrels and repeat offenders (`server/recht.ts`, `sim.recht`)
- Ill will fades after 12 days without contact and grows with constant contact. Relatives try to mediate every 12 days at most.
- Sentences by number of offences: fine ×1, ×1.5, ×2.5, ×4; 0, 1, 2, 3 mornings in the pillory; from the 4th a council vote on banishment (gate `banish`). One offence is forgotten after 360 days.
- `aftermath()`: a verdict settles the quarrel behind it or makes it worse. `feudVerdict()`: feuds before the court cost more each time; in the end both have to stay apart for 60 days.

## Connection to Life (`sim.life`)
- `nightWatch()` (protection 0..0.7): The watch lowers the temptation to steal, makes discovery more likely (+0.5·w) and can put out a fire early at night (probability 0.5·w). Otherwise it reduces the damage. All calls are guarded in case the module is missing.
- `hunters()`: Hunters are preferred for the wolf hunt and raise the probability of success (+0.1 per hunter).
- Life pays into `sim.treasury` and calls `drama.strangersAllowed()` and `drama.onArrival()`. Inheritance and inheritance disputes belong to Drama.

## Hook lines in shared files (all commented with "drama")
- `server/sim.ts`:
  - Import.
  - Fields `treasury` and `drama`.
  - In `SaveState`: `treasury?` and `drama?`.
  - Calls of `this.drama.onAmity` and `this.drama.onDispute` in `dialogueOutcome`, `endConv` and `hear`.
  - `drama.step()` in `step()`, `drama.daily()` in `daily()`.
  - Priest hook in `fillVacancy`, `drama.onDeath` in `die()`.
  - `if (this.drama.god(ev)) return;` in `god()`, `drama.onArrival(s)` in the case "stranger".
  - `drama.addRep` when a purse is returned.
  - `village` in `stats()`, `...drama.detail(a)` in `detail()`, plus saving and loading.
- `shared/protocol.ts` (additive only): `VillageView`, `Stats.village?`, `AgentDetail.ruf?/feuds?/standing?`, 10 new `GodEvent` values.
- `server/ai/brain.ts`: `askNoul` and `askChoice` with their own `dramaBudget` (0.5/s, burst 12).
- `server/ai/persona.ts`: one line `sim.drama?.personaLine(a)`.
- `server/main.ts`: `DRAMA_GODS` in the GODS list.
- `client/ui3d.ts`: grouped god buttons, `rufHtml`, `drawDorfordnung`.
- `client/main3d.ts`: `DramaFx`.
- `client/style3d.css`: block `[Drama]`.
- `tools/mock-server.ts`: fallback text for the new GodEvents (type error fixed).

Old saves load without changes: all fields have defaults, the first event comes after 3 days, the first crisis after about 15 days at the earliest.

## Tuning (offline, 120 village days from the live state, without AI, 3 seeds, each against the baseline with Drama switched off)
| Seed | Mood Drama / baseline | Chronicle patterns (distinct) | Event types | Council decisions | Feuds / reconciliations | Thefts | Pop. min |
|---|---|---|---|---|---|---|---|
| 0 | 0.353 / 0.377 (with plague) | 112 / 88 | 9 | 4 | 1 / 0 | 2 | 57 |
| 1 | 0.367 / 0.370 | 126 / 81 | 9 | 5 | 4 / 2 | 3 | 59 |
| 2 | 0.381 / 0.383 | 101 / 92 | 9 | 6 | 0 / 0 | 1 | 59 |

About 9–12 events in 120 days, including one crisis; 3–6 council decisions (roughly 1–3 per season); banishments are rare. On average the mood is about 0.01 lower; this comes almost entirely from the plague (−0.2 mood while it lasts). Without the plague it is the same (0.388 versus 0.391). Coins fall by about 20–25% relative to the baseline (levy into the treasury, tax collector, merchants), which is intended: before, money kept growing forever. Short run with AI (own server :8441, all god buttons triggered): no errors, Jeff decides votes, taking in after a fire and court verdicts.

Test script: `/tmp/claude-1001/s/436387090875/scratchpad/drama/offline.ts [days] [on|off] [seed]`.

## Known gaps
- Whoever is banished or moves on (preacher, rejected stranger) gets `alive=false` with `cause` "verbannt" or "weitergezogen" respectively. `detail()` then shows "† Dead (banished)"; the `deaths` counter is not incremented. Life has its own `depart()`; the two could be unified.
- On inheritance the coins of the deceased are distributed. If Life also bequeaths something, only whoever runs first counts (Drama sets `dead.coins = 0`).
- If the host buys another house via Life, the families taken in move along. On rebuilding they still return correctly.
- The wolves are small in the 3D view and hard to see in the forest. The flames are simple cones.
