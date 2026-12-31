[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../configuration.md)

# Einstellungen des Servers

Optionen beim Start, Umgebungsvariablen und Dateien, die der Server liest. Was jeder Browser für sich einstellt, etwa Grafik und Wetter, steht unter [Zuschauen und Spielen](playing.md).

## Optionen und Variablen

| Option / Variable | Standard | Bedeutung |
|---|---|---|
| `--port N`, `PORT` | `8420` | Port für HTTP und WebSocket |
| `--data VERZ` | `data/` im Repository | Datenverzeichnis: Spielstand, Berichte, Passwort |
| `--lang en\|de\|pl`, `THECITY_LANG` | `en` | Sprache einer **neuen** Welt; bei einem vorhandenen Spielstand wirkungslos, er behält seine Sprache (siehe [Sprache](worlds.md#sprache)) |
| `--no-ai`, `THECITY_AI=0` | KI an | nur Regeln: ganze Gespräche und begründete Entscheidungen, aber die gleichen paar hundert Sätze kehren mit der Zeit wieder |
| `BIND_ADDR` | `0.0.0.0` | nur Docker Compose: Adresse, auf der der Port lauscht; `127.0.0.1` hinter einem Proxy |
| `TRUST_PROXY=1` | aus | hinter einem Reverse Proxy: die Adresse der Besucher für die Passwortsperre aus `X-Forwarded-For` nehmen (nur, wenn der Server nicht direkt erreichbar ist) |
| `LLM_URL` | `http://localhost:8000/v1` (ohne Docker); leer (Docker Compose) | Textmodell (OpenAI-API), auch für Dialoge, wenn es kein Dialogmodell gibt; **ausdrücklich leer = aus** |
| `LLM_MODEL` | `gemma-4-26b` (ohne Docker); leer (Docker Compose) | Modellname für `LLM_URL` |
| `LLM_API_KEY`, `OPENAI_API_KEY` | – | Bearer-Schlüssel für das Textmodell (OpenRouter); `OPENAI_API_KEY` ist der Ersatz. Gehört nur in die von Git ignorierte `.env` |
| `DIALOG_LLM_URL` | `http://127.0.0.1:8016/v1` (ohne Docker); leer (Docker Compose) | Dialogmodell; `off` oder ausdrücklich leer: Dialoge gehen an `LLM_URL`, falls gesetzt, sonst Vorlagen |
| `DIALOG_LLM_MODEL` | `dorf-dialog` (ohne Docker); leer (Docker Compose) | Modellname für Dialoge |
| `DIALOG_LLM_API_KEY` | – | Bearer-Schlüssel für den Dialogserver, falls er einen verlangt |
| `JEV_URL` | `http://127.0.0.1:8013` (ohne Docker); `http://ollaya:11435` (Docker Compose, nicht gesetzt) | Entscheidungsmodell (`POST /v1/systemone`); ausdrücklich leer = aus, Entscheidungen gehen dann an `LLM_URL`, falls gesetzt |
| `JEV_MODEL` | `Jeff-1.1-Qwen-4B` (ohne Docker); `laya:multilingual` (Docker Compose) | Modellname für Entscheidungen |
| `JEV_API_KEY`, `OLLAYA_API_KEY` | – | Bearer-Schlüssel für den Entscheidungsserver, falls er einen verlangt |
| `OLLAYA_PORT`, `OLLAYA_MODEL` | `11435`, Ersatz für `JEV_MODEL` | Port von Ollaya auf dem Rechner; Modell, das `ollaya-init` lädt |
| `LLM_DEBUG` | `0` | `1` = eine Logzeile je Modellanfrage, `2` = auch mit den Texten |
| `LLM_REASONING_EFFORT` | – | geht als `reasoning_effort` an die Modellserver (für Modelle, die zu lange nachdenken) |
| `THECITY_NO_RESPAWN=1` | aus | Laden und „Neues Dorf“ starten den Server neu: Damit beendet er sich nur, und systemd oder `tools/run-server.sh` startet ihn wieder. In Containern ist das von selbst so |
| `THECITY_ROOT` | Ort des Skripts | Wurzel des Repositorys für die Shell- und Python-Helfer in `ai/` und `tools/` |
| `data/god-password.txt` | fehlt = gesperrt | Passwort für Gott-Modus und Tempowechsel |
| `data/discord.json` | – | `{"channel": "…", "mention": "…"}` für die Discord-Skripte |

## Spielgleichgewicht

Die meisten Stellschrauben für das Spielgleichgewicht stehen als benannte Konstanten am Anfang der Module, etwa `GELD` und `KONSUM` in `server/geld.ts`, der Wissensbaum in `server/wissensbaum.ts` und `HOF` in `server/entwicklung.ts`. Erklärt werden sie in den [Entwurfsnotizen](README.md#entwurfsnotizen).
