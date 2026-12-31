[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/docker.md)

# Running it with Docker

From nothing to a running village with Docker Compose, and everything you need afterwards: password, models, updates, moving. Prefer to run it directly? See [Bare metal](bare-metal.md).

## What you need

- Docker with Compose v2.24 or newer
- about 2 GB of free disk space for the images and the decision model
- no Bun, no models and no graphics card on the server

## Start

```bash
git clone <this repository> thecity
cd thecity
cp .env.example .env
docker compose up -d --build
```

Open **http://localhost:8420**. The first start takes a few minutes, because it downloads the decision model. A new village with 50 people is waiting afterwards.

| Container | What it does |
|---|---|
| `thecity` | the game: simulation, web page and WebSocket |
| `ollaya` | the small decision model, on the CPU |
| `ollaya-init` | downloads that model once and then exits; "Exited (0)" is correct |

### Without any AI

To run the game alone, without the decision model and without calls to other model servers:

```bash
THECITY_AI=0 docker compose up -d --build --no-deps thecity
```

To make this permanent, set `THECITY_AI=0` in `.env`. Then use `docker compose up -d --build --no-deps thecity` wherever this page says `up` or `start`; otherwise Compose starts the model container as well, or complains that it is missing.

## God mode and speed

God mode and the speed buttons stay locked until there is a password. It lives in the data volume and works at once, without a restart:

```bash
docker compose exec thecity sh -c "printf '%s' 'choose-a-password' > /app/data/god-password.txt"
```

## Settings

Compose reads `.env`. The most important entries:

| Entry | Default | Meaning |
|---|---|---|
| `PORT` | `8420` | port of the game |
| `THECITY_LANG` | `en` | language of a **new** world: `en`, `de` or `pl` |
| `THECITY_AI` | empty | `0` turns all models off |
| `LLM_URL`, `LLM_MODEL` | OpenRouter | writing model |
| `DIALOG_LLM_URL` | a server on the host, port 8000 | dialogue model |
| `JEV_URL` | the `ollaya` container | decision model |

After a change, `docker compose up -d` applies it. [Configuration](configuration.md) has the full list.

### Models in Docker

Only the decision model is part of the stack. The two others run elsewhere, and both have a default:

- **Writing** goes to OpenRouter. It needs a key: put `OPENAI_API_KEY` or `LLM_API_KEY` into `.env`, never into git or a chat. Without a key the calls fail and the village writes from templates.
- **Dialogues** go to `http://host.docker.internal:8000/v1`, a model server on the host. If you use Splash for it, start it with `--allowed-host host.docker.internal`.

Three things to remember:

- An entry that is **missing** uses the default; an entry that is **there but empty** (`LLM_URL=`) turns that model off.
- From inside a container the host is `host.docker.internal`, not `localhost`.
- To use a decision server of your own, set `JEV_URL`, for example `http://host.docker.internal:8013`. `JEV_MODEL` must be a model it knows; `laya:multilingual` suits all three languages.

[Running with AI models](ai-models.md) explains which models fit.

## Everyday commands

| What | Command |
|---|---|
| Is it running? | `docker compose ps` |
| Follow the log | `docker compose logs -f thecity` |
| State as JSON | `curl -s http://localhost:8420/health` |
| Stop (the world is saved) | `docker compose stop` |
| Start again | `docker compose start` |
| Remove the containers, keep the world | `docker compose down` |

> **Careful:** `docker compose down -v` also deletes the volumes, and with them the village.

## Update

```bash
git pull
docker compose up -d --build
```

The village is saved when the old container stops, and goes on in the new version.

## Copy or move the world

Everything is in the volume `thecity-data`, mounted at `/app/data`. The save game is one file, written every minute, and can be copied while the game runs:

```bash
docker compose cp thecity:/app/data/world.json ./world.json
```

To put it into another installation:

```bash
docker compose stop thecity
docker compose cp ./world.json thecity:/app/data/world.json
docker compose up -d --no-deps thecity
```

## Behind a reverse proxy

The server speaks plain HTTP. If others are to reach it over the internet, put a proxy with HTTPS in front; it has to pass WebSockets through (path `/ws`). [Bare metal](bare-metal.md#behind-a-reverse-proxy) has an example for nginx.

This file next to `docker-compose.yml` keeps both ports on the machine itself and tells the game to trust the address the proxy passes on. Without it, the password lockout would hit all visitors at once:

```yaml
# docker-compose.override.yml
services:
  thecity:
    environment:
      TRUST_PROXY: "1"
    ports: !override
      - "127.0.0.1:8420:8420"
  ollaya:
    ports: !override
      - "127.0.0.1:11435:11435"
```

## When something is wrong

| You see | Reason and remedy |
|---|---|
| `thecity` does not start and waits | `ollaya-init` is still downloading: `docker compose logs -f ollaya-init` |
| "port is already allocated" | set another `PORT` or `OLLAYA_PORT` in `.env` |
| God mode does not accept the password | the file is missing, or the address is locked out after wrong attempts; wait a little |
| The language does not change | it belongs to the world; start a new village, see [Worlds](worlds.md#language) |
| Nobody talks freely | no writing or dialogue model answers; `/health` shows which ones do |
