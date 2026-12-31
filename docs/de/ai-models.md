[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../ai-models.md)

# Betrieb mit KI-Modellen

Alle Modelle sind optional. Ohne sie läuft das Dorf nach Regeln und führt eigene Gespräche; mit ihnen reden, schreiben und entscheiden die Leute freier. Was welches Modell tut, steht unter [Wie es funktioniert](how-it-works.md#wer-entscheidet-regeln-und-modelle).

## Einrichten

Die Befehle unten gelten für einen Server [ohne Docker](bare-metal.md). In Docker kommen dieselben Namen in die `.env`, siehe [Docker](docker.md#modelle-in-docker).

Die Modelle, ihre Gewichte und Python-Umgebungen sind **nicht** in diesem Repository und müssen selbst eingerichtet werden. Jede Kombination funktioniert. Was fehlt, übernehmen die Regeln.

1. **Textmodell (am besten zuerst):** ein beliebiger OpenAI-kompatibler Endpunkt, z. B. vLLM, llama.cpp `llama-server`, Ollama oder LM Studio. Das Modell sollte gut Deutsch schreiben.
   ```bash
   export LLM_URL=http://localhost:8000/v1
   export LLM_MODEL=<Modellname, wie ihn der Server kennt>
   ```
2. **Dialogmodell:** ein weiterer OpenAI-kompatibler Endpunkt. Ohne destilliertes Modell zeigt man auf das Textmodell oder schaltet es ab; die Dialoge gehen dann an `LLM_URL`.
   ```bash
   export DIALOG_LLM_URL=http://127.0.0.1:8016/v1   # oder: off
   ```
3. **Entscheidungsmodell:** ein JEV-kompatibler Server (bei uns Jeff-1.1-Qwen-4B mit `jeff-serve`; unsere Einstellungen stehen in `ai/run-jeff.sh`). Ohne ihn entscheidet das Textmodell oder die Regeln.
   ```bash
   export JEV_URL=http://127.0.0.1:8013
   ```

Danach den Server ohne `--no-ai` starten:

```bash
bun run server/main.ts
```

Jede Minute zeigt das Log, welche Modelle antworten, die mittlere Antwortzeit, Zeitüberschreitungen und die Zahl der Dialoge. `GET /health` liefert dasselbe als JSON.

Hardware: Wir entwickeln auf einer NVIDIA DGX Spark (GB10, 128 GB gemeinsamer Speicher), auf der alle drei Modelle nebeneinander laufen. Die Simulation selbst braucht sehr wenig: einen CPU-Kern und einige hundert MB Arbeitsspeicher.

## Das destillierte Dialogmodell

Das Dialogmodell wurde aus den Antworten des großen Textmodells im Spiel destilliert:

1. Erfassung der Prompts in `server/ai/llm.ts` → `data/llm-capture.jsonl`
2. Bereinigen und Aufteilen: `ai/distill/scripts/prep.py`
3. LoRA-Feinabstimmung von Qwen3 (1,7 und 4 Mrd. Parameter): `ai/distill/scripts/train.py`
4. Zusammenführen, nach GGUF umwandeln, quantisieren (llama.cpp)
5. Bewertung gegen das Lehrermodell: `ai/distill/scripts/eval-dialog.ts` prüft gültiges JSON, Sprecherwechsel, den vorgegebenen Ausgang und die Zeilenlänge
6. Betrieb: `ai/distill/scripts/llama-serve.sh` / `ai/run-dorf.sh`

Die ausführliche Beschreibung mit allen Zahlen steht in [destillation.md](../destillation.md).
