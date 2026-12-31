[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../desktop-client.md)

# Desktop-Programm

Das Spiel in einem eigenen Fenster, für Windows, Linux und macOS.

In `desktop/` liegt ein kleines Programm, das dasselbe Spiel in einem eigenen Fenster zeigt. Es verlangt die schnelle Grafikkarte, wird nicht von der Treiber-Sperrliste des Browsers gebremst und läuft auch im Hintergrund flüssig weiter. Das Bild selbst ist dasselbe wie in einem Browser mit funktionierender Grafikbeschleunigung.

## Installieren

Fertige Downloads gibt es hier noch nicht: zuerst die Zip-Datei für das eigene System [selbst bauen](#selbst-bauen), das dauert eine Minute.

- **Windows:** `TheCity-win32-x64.zip` entpacken und `TheCity.exe` starten; beim ersten Start fragt es nach der Adresse des Servers. Das Programm ist nicht signiert, Windows warnt deshalb einmal.
- **Linux:** `TheCity-linux-x64.zip` entpacken und `TheCity/thecity` starten. Verbietet das System die Sandbox von Chromium, hilft `--no-sandbox`.
- **macOS:** `TheCity-darwin-arm64.zip` (Apple Silicon) oder `TheCity-darwin-x64.zip` (Intel) entpacken und `TheCity.app` öffnen; beim ersten Start fragt es nach der Adresse des Servers. Das Programm ist weder signiert noch notarisiert, der erste Start wird deshalb blockiert: unter Systemeinstellungen → Datenschutz & Sicherheit → „Dennoch öffnen“ erlauben, oder die Markierung mit `xattr -dr com.apple.quarantine TheCity.app` entfernen.

## Tasten und Menü

`F11` ist Vollbild; im Programmmenü stehen die Serveradresse und die benutzte Grafikkarte (unter macOS in der Menüleiste, `F11` braucht dort eventuell `Fn`).

## Selbst bauen

Das packt die Zip-Dateien nach `desktop/dist/`, unter Linux, macOS oder WSL. Nötig sind curl, unzip, zip und entweder sha256sum oder shasum.

```bash
desktop/build.sh win32-x64       # Windows x64 (win32-arm64 geht auch)
desktop/build.sh linux-x64       # Linux x64 (linux-arm64 geht auch)
desktop/build.sh darwin-arm64    # macOS, Apple Silicon
desktop/build.sh darwin-x64      # macOS, Intel
```

Die CI packt `win32-x64`, `linux-x64`, `darwin-x64` und `darwin-arm64`, sobald sich `desktop/` auf `main` ändert.
