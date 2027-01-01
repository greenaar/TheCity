[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/development.md)

# Development and tests

How to run, test and photograph the game while working on it. The code is laid out in [Architecture](architecture.md), the models in [Running with AI models](ai-models.md).

## Commands

```bash
bun run check                                     # TypeScript type check
bun run test                                      # type check, client bundles and all tools/*-check.ts
bun run dev                                       # server with --watch
bun server/main.ts --port 8497 --data /tmp/copy --no-ai   # test server on a copy of the world
bun tools/shot.ts "http://localhost:8420/?cam=40,30,30,20" shot.png   # headless screenshot
curl http://localhost:8420/check                   # what the running village is short of (read-only)
bun tools/llm-usage.ts                            # what the LLM is used for (needs capture)
```

## Good to know

- Screenshot and UI tools use Playwright (`bunx playwright install chromium` once).
- **Never test against your live data directory.** Copy `data/` and use `--data` and another port.
- `tools/golden.ts` runs the simulation headless without AI and dumps every message as JSON lines: `THECITY_LANG=en bun tools/golden.ts out.jsonl 40`. `tools/golden-diff.ts` compares two dumps, `tools/lang-scan.ts` lists German text left in an English dump (it should print nothing).
- `tools/*-test.ts` and `tools/*-probe.ts` are small scenario tests and WebSocket probes, e.g. for the password check.
- `tools/gen-*.py` generate the textures through a local ComfyUI with FLUX.2 [klein]. The finished textures are already in `client/assets/tex/`.
- `docker build --target test .` runs all checks in the same environment as CI.
- The tables in [Gates](gates.md) and the [newer laws](laws.md) are compared with the code by `tools/maturity-check.ts` and `tools/laws-table.ts --check`.
- Every change gets an entry in the [changelog](../CHANGELOG.md) in the same commit.
