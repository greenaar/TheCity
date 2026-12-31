[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/configuration.md)

# Configuration

Command-line options, environment variables and files the server reads. Options for each browser, such as graphics and weather, are in [Watching and playing](playing.md).

## Options and variables

| Option / variable | Default | Meaning |
|---|---|---|
| `--port N`, `PORT` | `8420` | HTTP and WebSocket port |
| `--data DIR` | `data/` in the repository | data directory: save game, reports, password |
| `--lang en\|de\|pl`, `THECITY_LANG` | `en` | language of a **new** world; ignored for an existing save, which keeps its own (see [Language](worlds.md#language)) |
| `--no-ai`, `THECITY_AI=0` | AI on | rules only: whole conversations and decisions with reasons, but the same few hundred lines come back after a while |
| `BIND_ADDR` | `0.0.0.0` | Docker Compose only: address the port listens on; `127.0.0.1` behind a proxy |
| `TRUST_PROXY=1` | off | behind a reverse proxy: take the visitor's IP from `X-Forwarded-For` for the password lockout (only if the server is not reachable directly) |
| `LLM_URL` | `http://localhost:8000/v1` (host); empty (Docker Compose) | writing model (OpenAI API), also dialogues if there is no dialogue model; **explicitly empty = off** |
| `LLM_MODEL` | `gemma-4-26b` (host); empty (Docker Compose) | model name for `LLM_URL` |
| `LLM_API_KEY`, `OPENAI_API_KEY` | — | Bearer key for the writing model (OpenRouter); `OPENAI_API_KEY` is the fallback. Put it only in the gitignored `.env` |
| `DIALOG_LLM_URL` | `http://127.0.0.1:8016/v1` (host); empty (Docker Compose) | dialogue model; `off` or explicitly empty: dialogues go to `LLM_URL` if set, otherwise templates |
| `DIALOG_LLM_MODEL` | `dorf-dialog` (host); empty (Docker Compose) | model name for dialogues |
| `DIALOG_LLM_API_KEY` | — | Bearer key for the dialogue server, if it enforces one (Splash needs none) |
| `JEV_URL` | `http://127.0.0.1:8013` (host); `http://ollaya:11435` (Docker Compose, unset) | decision model (`POST /v1/systemone`); explicitly empty = off, decisions then go to `LLM_URL` if set |
| `JEV_MODEL` | `Jeff-1.1-Qwen-4B` (host); `laya:multilingual` (Docker Compose) | model name for decisions |
| `JEV_API_KEY`, `OLLAYA_API_KEY` | — | Bearer key for the decision server, if it enforces one (Ollaya: `OLLAYA_API_KEY` on the server) |
| `OLLAYA_PORT`, `OLLAYA_MODEL` | `11435`, fallback for `JEV_MODEL` | host port for the Ollaya service; model pulled by `ollaya-init` (same resolved value as `JEV_MODEL`) |
| `LLM_DEBUG` | `0` | `1` = one log line per model request, `2` = with the texts too |
| `LLM_REASONING_EFFORT` | — | passed to the model servers as `reasoning_effort` (for models that think too long) |
| `THECITY_NO_RESPAWN=1` | off | loading a save or starting a new village restarts the server: with this it only exits, and a supervisor such as systemd or `tools/run-server.sh` starts it again. Containers do this by themselves |
| `THECITY_ROOT` | script location | repository root for the shell/Python helpers in `ai/` and `tools/` |
| `data/god-password.txt` | missing = locked | password for god mode and speed changes |
| `data/discord.json` | — | `{"channel": "…", "mention": "…"}` for the Discord helper scripts |

## Game balance

Most game balance values live as named constants at the top of the modules, e.g. `GELD` and `KONSUM` in `server/geld.ts`, the tech tree in `server/wissensbaum.ts` and `HOF` in `server/entwicklung.ts`. The [design notes](README.md#design-notes) explain them.
