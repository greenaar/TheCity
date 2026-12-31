[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../desktop-client.md)

# Desktop-Programm

Das Spiel in einem eigenen Fenster, für Windows, Linux und macOS.

In `desktop/` liegt ein kleines Programm, das dasselbe Spiel in einem eigenen Fenster zeigt. Es verlangt die schnelle Grafikkarte, wird nicht von der Treiber-Sperrliste des Browsers gebremst und läuft auch im Hintergrund flüssig weiter. Das Bild selbst ist dasselbe wie in einem Browser mit funktionierender Grafikbeschleunigung.

## Installieren

Die fertigen Zip-Dateien liegen auf der Release-Seite des Repositorys (`desktop-v…`).

- **Windows:** `TheCity-win32-x64.zip` entpacken und `TheCity.exe` starten; beim ersten Start fragt es nach der Adresse des Servers. Das Programm ist nicht signiert, Windows warnt deshalb einmal.
- **Linux:** `TheCity-linux-x64.zip` entpacken und `TheCity/thecity` starten. Verbietet das System die Sandbox von Chromium, hilft `--no-sandbox`.
- **macOS:** `TheCity-darwin-arm64.zip` (Apple Silicon) oder `TheCity-darwin-x64.zip` (Intel) entpacken und `TheCity.app` öffnen; beim ersten Start fragt es nach der Adresse des Servers. Das Programm ist weder signiert noch notarisiert, der erste Start wird deshalb blockiert: unter Systemeinstellungen → Datenschutz & Sicherheit → „Dennoch öffnen“ erlauben, oder die Markierung mit `xattr -dr com.apple.quarantine TheCity.app` entfernen.

## Tasten und Menü

| Taste | Wirkung |
|---|---|
| `Alt` | zeigt das Menü: Serveradresse, Größe, benutzte Grafikkarte (unter macOS in der Menüleiste) |
| `F11` | Vollbild (unter macOS eventuell mit `Fn`) |
| `Strg` `+`, `Strg` `-`, `Strg` `0` | größer, kleiner, normale Größe (unter macOS `Cmd`) |
| `Strg` `R` | neu laden (unter macOS `Cmd`) |

Das Programm merkt sich den Server, die Größe und das Fenster, auch ob es maximiert war.

## Gut zu wissen

- **Passwort für Gottmodus und Tempo:** Das Programm fragt in einem kleinen Fenster danach, wie der Browser.
- **Server mit Anmeldung:** Verlangt ein Proxy vor dem Spiel Name und Passwort, fragt das Programm danach, einmal nach jedem Start.
- **Server läuft nicht:** Das Programm versucht es von selbst weiter und betritt das Dorf, sobald jemand antwortet.
- **Selbst gemachtes Zertifikat:** Der Computer muss ihm erst vertrauen, sonst meldet das Programm, dass niemand dafür bürgt.
- **Anderer Server für einen Start:** die Variable `THECITY_URL` setzen. Was man danach im Fenster wählt, zählt mehr.

## Selbst bauen

Das packt dieselben Zip-Dateien nach `desktop/dist/`, unter Linux, macOS oder WSL. Nötig sind curl, unzip, zip und entweder sha256sum oder shasum, für Windows außerdem Node oder Bun: Damit kommen unser Symbol und Name in das Programm.

```bash
desktop/build.sh win32-x64       # Windows x64 (win32-arm64 geht auch)
desktop/build.sh linux-x64       # Linux x64 (linux-arm64 geht auch)
desktop/build.sh darwin-arm64    # macOS, Apple Silicon
desktop/build.sh darwin-x64      # macOS, Intel
```

Die CI packt `win32-x64`, `linux-x64`, `darwin-x64` und `darwin-arm64`, sobald sich `desktop/` ändert; auf `main` wird daraus ein Release.

`desktop/check.sh desktop/dist/TheCity-linux-x64.zip` startet das gepackte Linux-Programm auf einem unsichtbaren Bildschirm und benutzt es: Passwort, Anmeldung, Neuladen, Fenster. Nötig sind xvfb und für das maximierte Fenster openbox. Die CI macht dasselbe, bevor sie etwas packt.
