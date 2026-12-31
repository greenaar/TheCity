[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/how-it-works.md)

# How it works

The mechanics behind the village: what a villager is, what drives the economy and society, and which part the AI plays.

## The idea

If you just let language-model agents chat with each other, you get polite small talk that goes in circles. A world only feels alive when there is **scarcity and consequence**: hunger, money, time, limited housing, things you can lose.

So TheCity is built the other way round:

- **The world runs on hard rules.** Food is grown, milled and baked. Wood is cut. Tools are forged from ore and charcoal. Houses decay. Winters are long. All of this is plain TypeScript simulation (`server/`).
- **The models only decide what a villager wants and what they say.** A small decision model picks between concrete options. A chat model writes the dialogues and the newspaper. Without any model the village still runs, on rules and sentence templates.

Time: at speed 1× one village year takes about one real week. You can run it faster (2×, 5×, 10×, 25×, 50×, 250×). Quiet nights, when nearly everyone sleeps, automatically fast-forward to the morning.

## What a villager is

Every agent has:

- **Temperament**, as numbers that act directly in the code, not only in the prompt: curiosity, anxiety, sociability, stubbornness. Children inherit a mix of their parents' values, with a little mutation.
- **A conscience** with a nonlinear curve. Small things don't bother it. Repeated wrongs make it numb. Great need can make it tip. Remorse partly restores it.
- **Emotions**, with a felt state and a shown state that can differ. Listeners read emotions imperfectly, so pretending, sympathy and misunderstandings are possible.
- **Needs** (hunger, rest, company, curiosity…), a job, a home, money and possessions.
- **Memory and relationships**: what they saw and heard, friends, rivals, feuds, reputation. Everyone only knows what they experienced or were told.
- **Beliefs with inertia**: small pushes bounce back. Only repeated experience or a dramatic event shifts them for good. Young villagers are malleable, old ones stubborn.
- **Life goals**: a partner, children, a house of their own, a craft. They age, marry, have children, move in or away, and die. Their lives are kept in the chronicle.

Some **special characters** arrive as strangers over time: a jester, a philosopher, a mathematician and others, each with an extreme temperament and their own ideas. There is also a pair of supernatural visitors whose true nature only the observer knows.

<table>
<tr>
<td width="50%"><img src="images/person-panel.jpg" alt="Side panel of one villager with goals, family and memories"><br><sub>Click anybody to read their life</sub></td>
<td width="50%"><img src="images/house-inside.jpg" alt="A house without its roof, with furniture and people"><br><sub>Click a house and the roof comes off</sub></td>
</tr>
</table>

## What happens in the village

**Economy:** real goods instead of abstract "food". There are farms and fields, a mill, a bakery, fishing and herding, a forest, a quarry, clay, a smithy with a charcoal kiln, an ore mine and a bloomery. Carts haul goods, and markets and travelling traders buy and sell. A small market tax goes to the village treasury. Upkeep, festivals and the liege lord's yearly tribute take money out of the game again.

**Knowledge:** the world has its own **invented natural laws** that a language model cannot already know, for example a herb that only cures fever after rain. Villagers suspect, test in front of witnesses, are wrong, argue with sceptics and keepers of old lore, and pass knowledge on, imperfectly. A knowledge tree with seven eras unlocks council projects such as stone roads, lanterns, a water pipe, a school, a granary, a town hall or a town wall. At 160 inhabitants the village can be granted town rights.

**Changing the place:** nothing has to stay where it was first built. Small changes are made by one to three people as soon as the village knows how: a garden pond, a level plot, a straighter lane, an empty house taken apart for its boards. Large ones go through the council and need money, the right laws, tools, a crew and weeks of work that you can watch: a school moves, the department store takes the place of three cottages, a street gets a new line, the river gets wider, a hill is flattened.
- **The new place first, the old one afterwards.** Nobody has to leave a home before the next one is finished, and they get something for the trouble. Whoever is affected votes accordingly.
- **Earth does not vanish.** What comes out of a pond lies on a heap until somebody needs a hill.
- **The rest of the village goes on.** Only the changed part is sent to the browser and drawn again.

**Society:**
- A church and a pastor; at some point a new pastor arrives and the village has to come to terms with him.
- An inn as a counterweight to the church.
- Hamlets that grow into villages with elders, dues, rivalries and a will of their own.
- Neighbour towns beyond the map, found by explorers once 60 % of it is explored: trade, news, marriages, letters, grudges.
- Illness that spreads from person to person: mild at first, serious only in a bigger, older town.
- Herds with births, wolves and shepherds; a family tree and life story for everybody.
- A village council that votes on laws and projects, and a village court for thefts.
- Feuds and reputation. Guilds form over time, some of them secret.
- Apprentices, festivals, weddings and funerals.
- Courtship before marriage, break-ups and, rarely, secret affairs. Neighbours notice, the village gossips, and a betrayed spouse may find out.

**A higher being:** a few villagers sense "something at the edge of the forest". Belief spreads through gossip, and the council may vote to build an altar (the pastor is against it). The being grants wishes, both good and bad, speaks in riddles at the change of seasons, and can fade away if nobody believes any more.

**Fate:** an event director keeps the tension up with harvest failures, floods, fires, sickness and strangers bringing rumours, so the village never gets too comfortable. A young village is spared the dangerous ones until it is old, big, dense and knowledgeable enough, see [Gates](gates.md).

**Reading the village:**
- a daily **newspaper**
- a **chronicle**, with everyday stories, deaths and turning points
- **reports at the end of every season** that keep real changes in the simulation apart from things that exist only in gossip
- a live report about the higher being
- an optional daily Discord digest (`tools/discord-daily.ts`)

## Who decides: rules and models

TheCity talks to up to three local model servers. All of them are optional.

| Role | What it does | Our setup | Variable |
|---|---|---|---|
| **Decisions** | Scores a villager's concrete options (e.g. "return the purse" vs. "keep it") from persona, values and situation. Returns probabilities, not text. | Jeff-1.1-Qwen-4B, an open JEV-style decision model, served on `:8013` (`ai/run-jeff.sh`) | `JEV_URL`, `JEV_MODEL` |
| **Dialogues** | Writes conversations between two villagers as JSON (4–8 lines, arguments, agreement, emotions), with the outcome given by the rules. | "dorf-dialog", a Qwen3-4B distilled from the large model, 4-bit GGUF in llama.cpp `llama-server` on `:8016` (`ai/run-dorf.sh`) | `DIALOG_LLM_URL`, `DIALOG_LLM_MODEL` |
| **Writing** | Newspaper, chronicle prose, season reports, the oracle, ideas for special characters, new [plans](land.md#170-plans-serverplaenets-class-plaene-simplaene) for the villagers; also the fallback for dialogues. | Any OpenAI-compatible chat endpoint (we use a ~26B model in vLLM on `:8000`) | `LLM_URL`, `LLM_MODEL` |

Design rules:

- **Rules decide when the models fail.** If a model is slow or down, the decision falls back to the rules and dialogues fall back to templates. The simulation never waits for a model.
- **Budgets and timeouts** keep the number of calls in check. Above 25× speed no AI dialogues are written.
- **A model never acts by itself.** Its plans may only combine conditions and actions from a fixed list. The server checks each one before use and again when a village is loaded.
- **Prompts carry words and numbers**, for example temperament, conscience, friends, enemies and the topic of argument. The nonlinear parts, like the conscience curve, stay in code.
- Optionally every chat request is **captured** with its prompt, answer, tokens and latency (`data/llm-capture.jsonl`). This serves as training data for distillation. `tools/llm-usage.ts` summarises it.

## Growing up safely: the gates

A young village needs time to grow and to learn. Fires, floods, robbers and more than a hundred smaller mishaps each wait until the village is old, big, dense and knowledgeable enough. [Gates](gates.md) lists them all with their numbers.

## Where to read more

The [design notes](README.md#design-notes) describe each part in depth: economy, drama, guilds, money, land and the rest.
