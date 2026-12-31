<p align="center"><img src="client/assets/favicon.png" width="112" alt="TheCity"></p>

# TheCity

*[Deutsche Fassung](README.de.md)*

**A medieval village that tells its own story.** Its people work, trade, gossip, argue, fall in love, vote, raise children and grow old. You watch them in a 3D diorama in your browser, read their newspaper and chronicle, and step in as a "god" if you like.

> **This is a fork, and most of its foundation is the work of others.** TheCity was created by [**Anselm68**](https://github.com/Anselm68/TheCity). [**Marx2**](https://github.com/Marx2/TheCity) added Docker Compose with the CPU decision model, the English and Polish versions, romance, saved games and much more. This fork builds on both. See [Credits](#license-and-credits).

<p align="center"><img src="docs/images/village.jpg" alt="A village in its ninth year: market square, church, railway and a balloon"><br><sub>A village in its ninth year: market square, church, railway and a balloon</sub></p>

## What makes it different

- **A world with consequences.** Bread is grown, milled and baked. Houses decay, winters are long, debts are due.
- **People with a mind of their own.** Temperament, conscience, memory, friends and feuds decide what somebody does next.
- **A village that grows up.** 50 settlers can become a town with a railway, a theatre and tube mail. 163 [expansions](docs/features.md) start by themselves when the time has come.
- **Hardships that wait.** Nothing dangerous happens until the village [can bear it](docs/gates.md).
- **AI if you want it.** Local language models can write conversations and the newspaper. Without them the village runs on rules and still has plenty to say.
- **Three languages:** English, German and Polish.

<table>
<tr>
<td width="50%"><img src="docs/images/square-winter.jpg" alt="The square and the roofs around it under snow"><br><sub>Winter. The market goes on, with mittens</sub></td>
<td width="50%"><img src="docs/images/night-market.jpg" alt="Coloured lights over the stalls after dark"><br><sub>The night market. It is long past bedtime, and nobody mentions it</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/circus.jpg" alt="Red and white tent, wagon and an elephant at the edge of the forest"><br><sub>The circus is here. The elephant has already met the front gardens</sub></td>
<td width="50%"><img src="docs/images/house-inside.jpg" alt="A house without its roof, with furniture and people"><br><sub>Click a house and the roof comes off</sub></td>
</tr>
</table>

**[See more pictures →](docs/screenshots.md)**

## Quick start

With [Bun](https://bun.sh) 1.4 or newer:

```bash
git clone https://github.com/greenaar/TheCity.git thecity
cd thecity
bun install
bun run server/main.ts --no-ai
```

Or with Docker:

```bash
git clone https://github.com/greenaar/TheCity.git thecity
cd thecity
cp .env.example .env
docker compose up -d --build
```

Then open **http://localhost:8420**. The full guides: [Docker](docs/docker.md) · [Bare metal](docs/bare-metal.md)

## Documentation

### The game

| Page | What is in it |
|---|---|
| [Features](docs/features.md) | all expansions by theme, and when each one starts |
| [Screenshots](docs/screenshots.md) | a tour in pictures |
| [How it works](docs/how-it-works.md) | villagers, economy, knowledge, society and the AI behind them |
| [Gates](docs/gates.md) | when fires, floods and smaller mishaps become possible |

### Playing

| Page | What is in it |
|---|---|
| [Watching and playing](docs/playing.md) | controls, panels, graphics settings |
| [God mode](docs/god-mode.md) | stepping in, and what makes up for it |
| [Desktop client](docs/desktop-client.md) | a window of its own on Windows, Linux and macOS |

### Running a server

| Page | What is in it |
|---|---|
| [Docker](docs/docker.md) | installing and running with Docker Compose |
| [Bare metal](docs/bare-metal.md) | installing and running directly with Bun, systemd included |
| [AI models](docs/ai-models.md) | which models help with what, and how to connect them |
| [Language model options](docs/llm-options.md) | measured token use, and what a paid model would cost |
| [Configuration](docs/configuration.md) | every option and variable |
| [Worlds, language and saves](docs/worlds.md) | starting, translating and keeping a village |
| [Security](docs/security.md) | before others can reach the server |
| [HTTPS and a login](proxy/README.md) | the optional Caddy service in the Compose file |

### Working on it

| Page | What is in it |
|---|---|
| [Architecture](docs/architecture.md) | how it fits together, file by file |
| [Development and tests](docs/development.md) | running, testing, taking pictures |

The [design notes](docs/README.md#design-notes) go deeper into each part of the simulation. What changed and when is in the [changelog](CHANGELOG.md).

## License and credits

### Where this comes from

| Project | By | What it contributed |
|---|---|---|
| [Anselm68/TheCity](https://github.com/Anselm68/TheCity) | **Anselm68** | **The original.** The idea, the simulation, the villagers and their decisions, guilds, council, chronicle and newspaper, the 3D client, the textures, the distilled dialogue model and the design notes in `docs/` |
| [Marx2/TheCity](https://github.com/Marx2/TheCity) | **Marx2** (Marx) | Docker Compose with the CPU decision model (Ollaya), support for remote language models, the multilingual village with English and Polish, romance and affairs, saved games and the game menu, the language model statistics and more speed steps |
| [greenaar/TheCity](https://github.com/greenaar/TheCity) | this fork | Everything in the [changelog](CHANGELOG.md): the growing map, neighbour towns, hardships and their gates, the many expansions |

Their commits are part of this repository's history, under their names. Thank you both: without you there would be no village. If you like the game, give the originals a star too. Problems with this fork belong here, not with them.

### License

The code is released under the **MIT License**, see [LICENSE](LICENSE). Fonts, textures and third-party models keep their own licenses:

- Fonts: Yrsa and Cantarell, SIL Open Font License (`client/assets/fonts/OFL.txt`)
- Textures (`client/assets/tex/`): generated locally with FLUX.2 [klein] **9B** via ComfyUI (`tools/gen-*.py`). The model is under the FLUX Non-Commercial License; it says outputs are not derivatives and Black Forest Labs claims no ownership of them, but whether outputs may be used commercially is disputed. The textures are therefore not covered by the MIT License. For commercial use, regenerate them with FLUX.2 [klein] 4B (Apache 2.0) by changing `unet_name` in `tools/gen-textures.py`.
- Decision model: Jeff-1.1-Qwen-4B, CC BY-NC 4.0 (non-commercial), not included
- 3D rendering: [three.js](https://threejs.org), MIT
- Inspired by the Stanford "Generative Agents" (Smallville) experiment and by classic settlement-building games
- Built together with [Claude Code](https://claude.com/claude-code)
