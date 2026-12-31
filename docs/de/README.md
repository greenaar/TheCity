[← TheCity](../../README.de.md) · [English](../README.md)

# Dokumentation

## Das Spiel

| Seite | Was darin steht |
|---|---|
| [Was das Spiel kann](features.md) | alle Erweiterungen nach Themen, und wann sie beginnen |
| [Bilder](screenshots.md) | ein Rundgang in Bildern |
| [Wie es funktioniert](how-it-works.md) | Bewohner, Wirtschaft, Wissen, Gesellschaft und die KI dahinter |
| [Schwellen](gates.md) | ab wann Brände, Hochwasser und kleinere Missgeschicke möglich sind |

## Spielen

| Seite | Was darin steht |
|---|---|
| [Zuschauen und Spielen](playing.md) | Bedienung, Fenster, Grafik |
| [Gott-Modus](god-mode.md) | eingreifen, und was es ausgleicht |
| [Desktop-Programm](desktop-client.md) | ein eigenes Fenster unter Windows, Linux und macOS |

## Einen Server betreiben

| Seite | Was darin steht |
|---|---|
| [Docker](docker.md) | einrichten und betreiben mit Docker Compose |
| [Sprachmodelle: Verbrauch und Kosten](../llm-options.md) | gemessene Tokens und was ein bezahltes Modell kosten würde (englisch) |
| [Ohne Docker](bare-metal.md) | direkt mit Bun einrichten und betreiben, auch als systemd-Dienst |
| [KI-Modelle](ai-models.md) | welches Modell wobei hilft und wie man es anschließt |
| [Einstellungen des Servers](configuration.md) | alle Optionen und Variablen |
| [Welten, Sprache und Spielstände](worlds.md) | ein Dorf beginnen, übersetzen und aufheben |
| [Sicherheit](security.md) | bevor andere den Server erreichen |

## Daran arbeiten

| Seite | Was darin steht |
|---|---|
| [Aufbau](architecture.md) | wie alles zusammenhängt, Datei für Datei |
| [Entwicklung und Tests](development.md) | starten, prüfen, fotografieren |

## Entwurfsnotizen

Notizen, die beim Bau der einzelnen Teile entstanden: Ideen, Regeln, Zahlen und was geprüft wurde. Ältere beschreiben den Stand von damals. Sie sind englisch.

**Simulation**

- [Land and food, and every expansion in detail](../land.md)
- [Economy: real goods instead of flat food](../wirtschaft.md)
- [Money: upkeep, liege lord, festivals](../geld.md)
- [Smithy and production chain](../schmiede.md)
- [Transport, jobs and hearts](../transport.md)
- [Knowledge tree, major projects, town charter](../entwicklung.md)
- [The 113 newer entries of the knowledge tree](../laws.md)
- [Knowledge and chronicle](../wissen-chronik.md)

**Leute und Gesellschaft**

- [Life goals, arrivals, apprenticeship](../leben.md)
- [Housing and leisure](../wohnen-freizeit.md)
- [Individual houses and renovations](../haeuser.md)
- [Fate, feuds, court and council](../drama.md)
- [Guilds](../gilden.md)
- [Special figures](../figuren.md)
- [Angel and demon](../engel-daemon.md)
- [The higher being and its altar](../wesen.md)
- [Season reports](../monatsbericht.md)

**Grafik**

- [Village life and details](../optik.md)
- [World and light](../grafik-welt.md)
- [Nature](../grafik-natur.md)
- [Buildings](../grafik-gebaeude.md)
- [People and animals](../grafik-bewohner.md)
- [Interface](../grafik-oberflaeche.md)

**Modelle**

- [Distilling the dialogue model](../destillation.md)
