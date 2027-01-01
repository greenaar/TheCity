[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/worlds.md)

# Worlds, language and saves

How a world begins, which language it speaks, and where it is kept.

## A new village

<p align="center"><img src="images/new-village.jpg" width="820" alt="Settings panel with saves, options and a form for a new village"><br><sub>Settings: saves, options, and the form for a new village at the bottom</sub></p>

On its first start the server creates a village of 50 people. Under **Settings → New village** you start another one and choose:

- the **landscape**: river valley, coast, mountains, deep forest, plains or a desert oasis
- the **founders**: settlers, merchants, pilgrims, or refugees who start with next to nothing
- up to five **goals**, if you like, and the language

The village you leave behind is kept as the save `autosave`.

## Language

TheCity speaks English, German and Polish. Everything a villager says, the chronicle, the newspaper, the reports, the names, the LLM prompts and the whole UI exist in all three languages.

- The language is chosen **once, when a world is created**: `--lang de`, `--lang pl` or `THECITY_LANG=pl` (default `en`). It is stored in `data/world.json` and cannot be changed later; a different `--lang` for an existing save is ignored with a warning. Saves from before multilingual support are German.
- To start a world in another language, use `--fresh` (or a new `--data` directory). In Docker Compose set `THECITY_LANG` in `.env` before the first start, or remove the data volume.
- `GET /health` reports the language of the running world; the server injects it into the page, so the browser needs no setting.
- Code comments and log lines are English only and are never translated.
- Writing, dialogue and decision models should handle the world's language. The prompts are written per language (`server/text/`), and the JSON keys they exchange with the models are the same in all languages.

**Adding a language:** add its code to `LANGS` in `shared/lang.ts`. The compiler then flags every text table (`server/text/*.ts`, `client/text/*.ts`) that has no entry for it. Each table is written as `const en = {...}; const de: typeof en = {...}; export const T = tx({ en, de });`, so a missing key or a function with a different signature is a compile error.

## Data and saves

Everything the running village produces lives in `data/` (git-ignored):

- `world.json`: the save game, written regularly and on shutdown (`SIGINT`)
- `saves/`: worlds saved by name under Settings, and `autosave`, the world that was running before you loaded another one or started a new village
- `reports/`: season reports (older ones: monthly, yearly) and look-backs as Markdown
- `dialogues.jsonl`, `llm-capture.jsonl`: dialogue log and optional prompt capture (past 1 GB the older half of the capture is dropped)
- `god-password.txt`, `discord.json`: local secrets and settings

To back up the village, copy `data/world.json` while the server is stopped, or any time (it is written atomically). To start a new village, stop the server and move `world.json` away.
