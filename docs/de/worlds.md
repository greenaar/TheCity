[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../worlds.md)

# Welten, Sprache und Spielstände

Wie eine Welt beginnt, welche Sprache sie spricht und wo sie liegt.

## Ein neues Dorf

<p align="center"><img src="../images/new-village.jpg" width="820" alt="Einstellungen mit Spielständen, Optionen und einem Formular für ein neues Dorf"><br><sub>Einstellungen: Spielstände, Optionen und unten das Formular für ein neues Dorf</sub></p>

Beim ersten Start legt der Server ein Dorf mit 50 Leuten an. Unter **Einstellungen → Neues Dorf** beginnt man ein anderes und wählt:

- die **Landschaft**: Flusstal, Küste, Bergland, tiefer Wald, Grasland oder eine Oase in der Wüste
- **wer es gründet**: Siedler, Kaufleute, Pilger oder Flüchtlinge, die mit fast nichts anfangen
- auf Wunsch bis zu fünf **Ziele** und die Sprache

Das bisherige Dorf bleibt als Spielstand `autosave` erhalten.

## Sprache

TheCity spricht Englisch, Deutsch und Polnisch. Alles, was Bewohner sagen, Chronik, Zeitung, Berichte, Namen, KI-Prompts und die ganze Oberfläche gibt es in allen drei Sprachen.

- Die Sprache wird **einmal beim Anlegen einer Welt** gewählt: `--lang de`, `--lang pl` oder `THECITY_LANG=pl` (Standard `en`). Sie steht in `data/world.json` und lässt sich nicht mehr ändern; ein abweichendes `--lang` bei vorhandenem Spielstand wird mit einer Warnung ignoriert. Spielstände aus der Zeit vor der Mehrsprachigkeit sind deutsch.
- Für eine Welt in einer anderen Sprache: `--fresh` (oder ein neues `--data`-Verzeichnis). Bei Docker Compose `THECITY_LANG` vor dem ersten Start in `.env` setzen oder das Datenvolume löschen.
- `GET /health` nennt die Sprache der laufenden Welt; der Server gibt sie an die Seite weiter, im Browser ist nichts einzustellen.
- Code-Kommentare und Log-Zeilen sind nur englisch und werden nie übersetzt.

**Eine Sprache hinzufügen:** ihr Kürzel in `LANGS` in `shared/lang.ts` eintragen. Der Compiler meldet dann jede Texttabelle (`server/text/*.ts`, `client/text/*.ts`), in der sie fehlt.

## Daten und Spielstände

Alles, was das laufende Dorf erzeugt, liegt in `data/` (von Git ignoriert):

- `world.json`: der Spielstand, regelmäßig und beim Beenden (`SIGINT`) geschrieben
- `saves/`: unter Einstellungen mit Namen gespeicherte Welten und `autosave`, die Welt, die vor dem Laden oder dem neuen Dorf lief
- `reports/`: Berichte jeder Jahreszeit (ältere: monatlich, jährlich) und Rückblicke als Markdown
- `dialogues.jsonl`, `llm-capture.jsonl`: Protokoll der Dialoge und die optionale Prompt-Erfassung (über 1 GB entfällt die ältere Hälfte der Erfassung)
- `god-password.txt`, `discord.json`: lokale Geheimnisse und Einstellungen

Zum Sichern kopiert man `data/world.json`, jederzeit, denn die Datei wird atomar geschrieben. Für ein neues Dorf den Server stoppen und `world.json` beiseitelegen.
