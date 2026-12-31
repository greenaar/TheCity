[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../development.md)

# Entwicklung und Tests

Wie man das Spiel beim Entwickeln startet, prüft und fotografiert. Wo was liegt, steht unter [Aufbau](architecture.md), alles zu den Modellen unter [Betrieb mit KI-Modellen](ai-models.md).

## Befehle

```bash
bun run check                                     # TypeScript-Typprüfung
bun run test                                      # Typprüfung, Client-Bundles und alle tools/*-check.ts
bun run dev                                       # Server mit --watch
bun server/main.ts --port 8497 --data /tmp/kopie --no-ai   # Testserver auf einer Kopie der Welt
bun tools/shot.ts "http://localhost:8420/?cam=40,30,30,20" shot.png   # Screenshot ohne Bildschirm
bun tools/llm-usage.ts                            # wofür das Sprachmodell gebraucht wird (braucht die Erfassung)
```

## Gut zu wissen

- Die Screenshot- und UI-Werkzeuge nutzen Playwright (einmalig `bunx playwright install chromium`).
- **Nie gegen das echte Datenverzeichnis testen.** `data/` kopieren und `--data` mit einem anderen Port verwenden.
- `tools/*-test.ts` und `tools/*-probe.ts` sind kleine Szenariotests und WebSocket-Proben, etwa für die Passwortprüfung.
- `tools/gen-*.py` erzeugen die Texturen über ein lokales ComfyUI mit FLUX.2 [klein]. Die fertigen Texturen liegen schon in `client/assets/tex/`.
- `docker build --target test .` führt alle Prüfungen in derselben Umgebung aus wie die CI.
- Die Tabellen unter [Schwellen](gates.md) und die [neueren Gesetze](../laws.md) vergleichen `tools/maturity-check.ts` und `tools/laws-table.ts --check` mit dem Code.
- Jede Änderung bekommt im selben Commit einen Eintrag im [Changelog](../../CHANGELOG.md).
