[← TheCity](../README.md) · [Deutsch](de/README.md)

# Documentation

## The game

| Page | What is in it |
|---|---|
| [Features](features.md) | all expansions by theme, and when each one starts |
| [Screenshots](screenshots.md) | a tour in pictures |
| [How it works](how-it-works.md) | villagers, economy, knowledge, society and the AI behind them |
| [Gates](gates.md) | when fires, floods and smaller mishaps become possible |

## Playing

| Page | What is in it |
|---|---|
| [Watching and playing](playing.md) | controls, panels, graphics settings |
| [God mode](god-mode.md) | stepping in, and what makes up for it |
| [Desktop client](desktop-client.md) | a window of its own on Windows, Linux and macOS |

## Running a server

| Page | What is in it |
|---|---|
| [Docker](docker.md) | installing and running with Docker Compose |
| [Language model options](llm-options.md) | measured token use, and what a paid model would cost |
| [Bare metal](bare-metal.md) | installing and running directly with Bun, systemd included |
| [AI models](ai-models.md) | which models help with what, and how to connect them |
| [Configuration](configuration.md) | every option and variable |
| [Worlds, language and saves](worlds.md) | starting, translating and keeping a village |
| [Security](security.md) | before others can reach the server |

## Working on it

| Page | What is in it |
|---|---|
| [Architecture](architecture.md) | how it fits together, file by file |
| [Development and tests](development.md) | running, testing, taking pictures |

## Design notes

Notes written while each part was built: ideas, rules, numbers and what was tested. Older ones describe the state of their time.

**Simulation**

- [Land and food, and every expansion in detail](land.md)
- [Economy: real goods instead of flat food](wirtschaft.md)
- [Money: upkeep, liege lord, festivals](geld.md)
- [Smithy and production chain](schmiede.md)
- [Transport, jobs and hearts](transport.md)
- [Knowledge tree, major projects, town charter](entwicklung.md)
- [The 107 newer entries of the knowledge tree](laws.md)
- [Knowledge and chronicle](wissen-chronik.md)

**People and society**

- [Life goals, arrivals, apprenticeship](leben.md)
- [Housing and leisure](wohnen-freizeit.md)
- [Individual houses and renovations](haeuser.md)
- [Fate, feuds, court and council](drama.md)
- [Guilds](gilden.md)
- [Special figures](figuren.md)
- [Angel and demon](engel-daemon.md)
- [The higher being and its altar](wesen.md)
- [Season reports](monatsbericht.md)

**Graphics**

- [Village life and details](optik.md)
- [World and light](grafik-welt.md)
- [Nature](grafik-natur.md)
- [Buildings](grafik-gebaeude.md)
- [People and animals](grafik-bewohner.md)
- [Interface](grafik-oberflaeche.md)

**Models**

- [Distilling the dialogue model](destillation.md)
