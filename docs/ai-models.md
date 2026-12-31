[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/ai-models.md)

# Running with AI models

All models are optional. Without them the village runs on rules and has its own conversations; with them people talk, write and decide more freely. What each model does is described in [How it works](how-it-works.md#who-decides-rules-and-models).

## Setting them up

The commands below are for a server [without Docker](bare-metal.md). In Docker the same names go into `.env`, see [Docker](docker.md#models-in-docker).

The models, their weights and Python environments are **not** in this repository. You need to set them up yourself. Any combination works; the missing parts fall back to rules.

1. **Writing model (recommended first):** any OpenAI-compatible endpoint, e.g. vLLM, llama.cpp `llama-server`, Ollama or LM Studio. The model must write well in the language of your world (English by default).
   ```bash
   export LLM_URL=http://localhost:8000/v1
   export LLM_MODEL=<model name as the server knows it>
   ```
2. **Dialogue model:** another OpenAI-compatible endpoint. If you don't have a distilled model, point it at the writing model or turn it off; dialogues then go to `LLM_URL`.
   ```bash
   export DIALOG_LLM_URL=http://127.0.0.1:8016/v1   # or: off
   ```
3. **Decision model:** a JEV-compatible server (we use Jeff-1.1-Qwen-4B with its `jeff-serve`; see `ai/run-jeff.sh` for our flags). Without it, decisions are made by the writing model or by the rules.
   ```bash
   export JEV_URL=http://127.0.0.1:8013
   ```

Then start the server without `--no-ai`:

```bash
bun run server/main.ts
```

Every minute the log shows which backends answer, the average latency, timeouts and dialogue counts. `GET /health` returns the same as JSON.

Hardware: we develop on an NVIDIA DGX Spark (GB10, 128 GB unified memory), where all three models run side by side. The simulation itself needs very little: one CPU core and a few hundred MB of RAM.

## The distilled dialogue model

The dialogue model was distilled from the large writing model's own outputs in the game:

1. Prompt capture in `server/ai/llm.ts` → `data/llm-capture.jsonl`
2. Cleaning and splitting: `ai/distill/scripts/prep.py`
3. LoRA fine-tuning of Qwen3 (1.7B and 4B): `ai/distill/scripts/train.py`
4. Merge, convert to GGUF, quantize (llama.cpp)
5. Evaluation against the teacher: `ai/distill/scripts/eval-dialog.ts` checks valid JSON, speaker turns, the required outcome and line length
6. Serving: `ai/distill/scripts/llama-serve.sh` / `ai/run-dorf.sh`

The full write-up, with numbers, is in [destillation.md](destillation.md).
