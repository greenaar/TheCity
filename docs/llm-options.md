# Language model options, token use and cost

TheCity uses three kinds of AI. Each can be switched off, and rules or sentence templates then do its work.

| Role | Variables | How often | Default in Docker Compose |
|---|---|---|---|
| **Decisions**: probabilities for a villager's options | `JEV_URL`, `JEV_MODEL`, `JEV_API_KEY` | several a minute | Ollaya on your CPU |
| **Dialogues**: conversations of two villagers | `DIALOG_LLM_URL`, `DIALOG_LLM_MODEL`, `DIALOG_LLM_API_KEY` | several a minute | templates |
| **Writing**: newspaper, letters, season report, oracle, decision trees | `LLM_URL`, `LLM_MODEL`, `LLM_API_KEY` | about eight an hour | templates |

`docker compose up -d --build` needs no key, no GPU and costs nothing. A language model mainly gives you conversations that fit the two people who have them.

## Token use, measured

From the request log of one real village with 50 to 70 inhabitants, about 40 hours of running time, `gemma4:26b`. Its speed was not held constant and your village will differ, so take the numbers as an order of magnitude.

| Purpose | Requests per hour | Tokens in (average) | Tokens out (average) | Limit for the answer |
|---|---|---|---|---|
| Dialogue | 294 | 1,134 | 155 (highest 277) | 280–480 |
| Newspaper, once per village week | 0.45 | 1,458 | 469 | 1,100 |
| Letters to the editor | 0.45 | 952 | 82 | 320 |
| Angel and demon, oracle | below 0.1 | 250 | 65 | 90–260 |
| Season report | once per season | 5,178 | 77 | 1,100 |
| Decision trees, three per village day | about 7.5 | 1,136 (one request) | 69 (one request) | 320 |

Half of all minutes with conversations had 5 or fewer, 95 % had 9 or fewer, the busiest had 19.

**Per day of real time:**

| | Requests | Tokens in | Tokens out |
|---|---|---|---|
| Dialogues, as measured | about 7,000 | about 8.0 million | about 1.1 million |
| Dialogues, highest the program allows (one every 2 s) | 43,200 | about 49 million | about 6.7 million |
| Writing only | about 200 | about 230,000 | about 18,000 |

Decision trees were added later. Their numbers are worked out from the schedule at normal speed and a single request, not measured over days.

**97 % of the tokens are dialogues.** Where they go decides what you pay.

### What it costs

`cost per day = 8.0 × price per million tokens in + 1.1 × price per million tokens out`

| Example price (in / out per million) | Dialogues per day | per 30 days |
|---|---|---|
| $0.05 / $0.25 | $0.68 | $20 |
| $0.10 / $0.50 | $1.35 | $41 |
| $2.00 / $10.00 | $27 | $810 |

The prices are examples to calculate with, not offers. Look up the current ones at your provider.

### What makes it more or less

- **The village never sleeps.** It runs and asks while no browser is open. Pause it (speed 0), stop the container, or set `THECITY_AI=0`.
- **Speed.** At a higher speed more conversations happen per real minute, up to the limit of one every 2 seconds. Above 25× no dialogues are requested at all.
- **Size.** More inhabitants meet more often. The prompt for one conversation hardly grows.
- **Thinking models** bill their hidden reasoning as output. It also counts against the answer limit, so the conversation can come back empty. Use a model without reasoning, or switch it off (see below).
- **Retries.** A dialogue that fails on `DIALOG_LLM_URL` is tried once more on `LLM_URL`. Some providers count failed requests.

### Decisions can reach the paid model

Decisions normally stay on Ollaya. They go to **`LLM_URL`** if

- `JEV_URL` is set but empty, or
- Ollaya cannot be reached or fails three times in a row, until it answers again.

Then every question is one request with a full description of the villager and one token of answer. A sample of the log showed 1 to 20 decisions a minute; the program allows up to about 4 a second. They never go to `DIALOG_LLM_URL`. So to be sure, use option 3 below, which leaves `LLM_URL` empty. This fallback also needs a server that returns `logprobs`; without them the rules decide, but the request has been made.

### Limits built into the program

| Limit | Value |
|---|---|
| Dialogues | 4 at once, then one every 2 seconds |
| Requests at the same time | 3 per model |
| Time for an answer | dialogue 30 s, then once more 15 s on the other model; newspaper 60 s; season report 90 s |
| After an error | pause of 5 s, 10 s, 20 s … up to 5 minutes; templates meanwhile |

There is **no daily limit and no budget** in the program. Set a spending limit on the key at your provider.

## Options for the language model

They are ready to use in [`docker-compose.yml`](../docker-compose.yml): comment out option 0 and uncomment one other. Keys go into `.env`.

| Option | Dialogues | Writing | Requests to a paid model per day |
|---|---|---|---|
| **0** (default) | templates | templates | 0 |
| **1** own server | own server | own server | 0 |
| **2** mixed | own server | remote | about 200 |
| **3** remote dialogues | remote | templates | about 7,000 |
| **4** all remote | remote | remote | about 7,000, plus decisions if Ollaya fails |

Settings in which only `LLM_URL` is set send the dialogues there as well. `DIALOG_LLM_URL=off` therefore does **not** save requests while `LLM_URL` is set.

### Option 1: your own server

Any server with an OpenAI-compatible `/v1/chat/completions`: Ollama (port 11434), vLLM (8000), llama.cpp `llama-server` (8080), LM Studio (1234).

- From inside the container `localhost` is the container. Use `http://host.docker.internal:<port>/v1` for the same machine, and make the server listen there (Ollama: `OLLAMA_HOST=0.0.0.0`; keep the port closed to the outside in your firewall).
- A conversation waits up to 28 seconds for its text. The measured village had answers in 1.7 s on average (median), 3.8 s at the 95th percentile. A 26B model on a CPU alone is usually too slow; try a small one or keep the templates.
- It must write good English, German or Polish, whichever your world speaks, and return valid JSON.
- Thinking: for `localhost` and `host.docker.internal` the program sends `enable_thinking: false`, which vLLM understands. Ollama ignores that and needs `LLM_REASONING_EFFORT=none`, as does any server on another machine.

### Options 2 to 4: a remote model

The examples use [OpenRouter](https://openrouter.ai). Any other provider works if its endpoint accepts `max_tokens` and `temperature`, because the program always sends both. Model names differ between providers.

- **Free models are too small for dialogues.** OpenRouter allows models ending in `:free` 20 requests a minute and 50 a day, or 1,000 a day once you have bought $10 of credits ([limits](https://openrouter.ai/pricing), as of December 2026; failed requests count). At 294 requests an hour that lasts about 10 minutes, or 3.5 hours. The writing role alone, as in option 2, needs about 200 a day: more than the 50, well within the 1,000. Beyond the limit the village uses its templates and its own decision trees.
- **Endpoints that refuse these fields do not work directly.** Anthropic's OpenAI-compatible endpoint, for example, answers a `temperature` below 1 with an error for Claude 4.7 and later. OpenAI's reasoning models want `max_completion_tokens` in place of `max_tokens`.
- `LLM_REASONING_EFFORT` is sent to both language models. Leave it empty if your provider rejects it.
- The prompts contain only the village: names, moods, chronicle. Nothing about you or your visitors.

## Options for the decision model

| Setting | Meaning |
|---|---|
| `JEV_MODEL=laya:multilingual` | default, for every village language |
| `JEV_MODEL=laya:en` | English worlds only |
| `JEV_MODEL=laya` | router, downloads both |
| `JEV_URL=http://…:8013` | another server with `POST /v1/systemone`, for example `jeff-serve` on a GPU (`ai/run-jeff.sh`) |
| `JEV_URL=` (empty) | none: decisions go to `LLM_URL` if set, otherwise to the rules |

On the measured server Ollaya took about 2.5 GB of RAM and 0.4 to 0.6 seconds per decision on the CPU. If it is too slow, villagers do not wait: the rules decide. For a very small machine set `THECITY_AI=0`.

## Check what is really used

- The start of the log names each model, its address and whether a key is set; then one line a minute: `docker compose logs -f thecity`
- In the game: overview, tab **LLM** (requests, tokens, errors by model and purpose since the start).
- `LLM_DEBUG=1` logs every request with its tokens.
- Every request is kept in `data/llm-capture.jsonl`, up to 1 GB. To summarise it like the table above (needs [Bun](https://bun.sh)):

  ```bash
  docker compose cp thecity:/app/data/llm-capture.jsonl . && bun tools/llm-usage.ts llm-capture.jsonl
  ```
