<p align="center"><img src="client/assets/favicon.png" width="112" alt="TheCity"></p>

# TheCity

*[English version](README.md)*

**Ein mittelalterliches Dorf, das sich selbst erzählt.** Seine Leute arbeiten, handeln, tratschen, streiten, verlieben sich, stimmen ab, ziehen Kinder groß und werden alt. Man sieht ihnen in einem 3D-Diorama im Browser zu, liest ihre Zeitung und Chronik und greift auf Wunsch als „Gott“ ein.

> **Dies ist ein Fork, und sein Fundament stammt größtenteils von anderen.** TheCity wurde von [**Anselm68**](https://github.com/Anselm68/TheCity) geschaffen. [**Marx2**](https://github.com/Marx2/TheCity) hat Docker Compose mit dem Entscheidungsmodell auf der CPU, die englische und polnische Fassung, Romanzen, Spielstände und vieles mehr ergänzt. Dieser Fork baut auf beiden auf. Siehe [Danksagungen](#lizenz-und-danksagungen).

<p align="center"><img src="docs/images/village.jpg" alt="Ein Dorf im neunten Jahr: Marktplatz, Kirche, Eisenbahn und ein Ballon"><br><sub>Ein Dorf im neunten Jahr: Marktplatz, Kirche, Eisenbahn und ein Ballon</sub></p>

## Was es besonders macht

- **Eine Welt mit Folgen.** Korn wird angebaut, gemahlen und gebacken. Häuser verfallen, Winter sind lang, Schulden werden fällig.
- **Leute mit eigenem Kopf.** Temperament, Gewissen, Erinnerungen, Freundschaften und Fehden bestimmen, was jemand als Nächstes tut.
- **Ein Dorf, das erwachsen wird.** Aus 50 Siedlern kann eine Stadt mit Eisenbahn, Theater und Rohrpost werden. 163 [Erweiterungen](docs/de/features.md) beginnen von selbst, wenn es so weit ist.
- **Härten, die warten.** Gefährliches geschieht erst, wenn das Dorf es [verkraftet](docs/de/gates.md).
- **KI, wenn man will.** Lokale Sprachmodelle können Gespräche und Zeitung schreiben. Ohne sie läuft das Dorf nach Regeln und hat trotzdem viel zu sagen.
- **Drei Sprachen:** Englisch, Deutsch und Polnisch.

<table>
<tr>
<td width="50%"><img src="docs/images/square-winter.jpg" alt="Der Platz und die Dächer ringsum unter Schnee"><br><sub>Winter. Der Markt geht weiter, mit Handschuhen</sub></td>
<td width="50%"><img src="docs/images/night-market.jpg" alt="Bunte Lichter über den Ständen nach Einbruch der Dunkelheit"><br><sub>Der Nachtmarkt. Es ist längst Schlafenszeit, und niemand erwähnt es</sub></td>
</tr>
<tr>
<td width="50%"><img src="docs/images/circus.jpg" alt="Rot-weißes Zelt, Wagen und ein Elefant am Waldrand"><br><sub>Der Zirkus ist da. Der Elefant kennt schon die Vorgärten</sub></td>
<td width="50%"><img src="docs/images/house-inside.jpg" alt="Ein Haus ohne Dach, mit Möbeln und Leuten"><br><sub>Ein Klick auf ein Haus hebt das Dach ab</sub></td>
</tr>
</table>

**[Mehr Bilder →](docs/de/screenshots.md)**

## Schnellstart

Mit [Bun](https://bun.sh) ab Version 1.4:

```bash
git clone https://github.com/greenaar/TheCity.git thecity
cd thecity
bun install
bun run server/main.ts --no-ai
```

Oder mit Docker:

```bash
git clone https://github.com/greenaar/TheCity.git thecity
cd thecity
cp .env.example .env
docker compose up -d --build
```

Dann **http://localhost:8420** öffnen. Die ausführlichen Anleitungen: [Docker](docs/de/docker.md) · [Ohne Docker](docs/de/bare-metal.md)

## Dokumentation

### Das Spiel

| Seite | Was darin steht |
|---|---|
| [Was das Spiel kann](docs/de/features.md) | alle Erweiterungen nach Themen, und wann sie beginnen |
| [Bilder](docs/de/screenshots.md) | ein Rundgang in Bildern |
| [Wie es funktioniert](docs/de/how-it-works.md) | Bewohner, Wirtschaft, Wissen, Gesellschaft und die KI dahinter |
| [Schwellen](docs/de/gates.md) | ab wann Brände, Hochwasser und kleinere Missgeschicke möglich sind |

### Spielen

| Seite | Was darin steht |
|---|---|
| [Zuschauen und Spielen](docs/de/playing.md) | Bedienung, Fenster, Grafik |
| [Gott-Modus](docs/de/god-mode.md) | eingreifen, und was es ausgleicht |
| [Desktop-Programm](docs/de/desktop-client.md) | ein eigenes Fenster unter Windows, Linux und macOS |

### Einen Server betreiben

| Seite | Was darin steht |
|---|---|
| [Docker](docs/de/docker.md) | einrichten und betreiben mit Docker Compose |
| [Ohne Docker](docs/de/bare-metal.md) | direkt mit Bun einrichten und betreiben, auch als systemd-Dienst |
| [KI-Modelle](docs/de/ai-models.md) | welches Modell wobei hilft und wie man es anschließt |
| [Sprachmodelle: Verbrauch und Kosten](docs/llm-options.md) | gemessene Tokens und was ein bezahltes Modell kosten würde (englisch) |
| [Einstellungen des Servers](docs/de/configuration.md) | alle Optionen und Variablen |
| [Welten, Sprache und Spielstände](docs/de/worlds.md) | ein Dorf beginnen, übersetzen und aufheben |
| [Sicherheit](docs/de/security.md) | bevor andere den Server erreichen |
| [HTTPS und Anmeldung](proxy/README.md) | der zuschaltbare Caddy-Dienst in der Compose-Datei (englisch) |

### Daran arbeiten

| Seite | Was darin steht |
|---|---|
| [Aufbau](docs/de/architecture.md) | wie alles zusammenhängt, Datei für Datei |
| [Entwicklung und Tests](docs/de/development.md) | starten, prüfen, fotografieren |

Die [Entwurfsnotizen](docs/de/README.md#entwurfsnotizen) gehen bei jedem Teil der Simulation in die Tiefe (englisch). Was sich wann geändert hat, steht im [Changelog](CHANGELOG.md).

## Lizenz und Danksagungen

### Woher das Spiel kommt

| Projekt | Von | Beitrag |
|---|---|---|
| [Anselm68/TheCity](https://github.com/Anselm68/TheCity) | **Anselm68** | **Das Original.** Idee, Simulation, Bewohner und ihre Entscheidungen, Gilden, Rat, Chronik und Zeitung, der 3D-Client, die Texturen, das destillierte Dialogmodell und die Entwurfsnotizen in `docs/` |
| [Marx2/TheCity](https://github.com/Marx2/TheCity) | **Marx2** (Marx) | Docker Compose mit dem Entscheidungsmodell auf der CPU (Ollaya), entfernte Sprachmodelle, das mehrsprachige Dorf mit Englisch und Polnisch, Romanzen und Affären, Spielstände und Spielmenü, Statistik der Sprachmodelle, weitere Geschwindigkeiten |
| [greenaar/TheCity](https://github.com/greenaar/TheCity) | dieser Fork | Alles im [Changelog](CHANGELOG.md): wachsende Karte, Nachbarstädte, Härten mit ihren Schwellen und die vielen Erweiterungen |

Ihre Commits stehen unter ihrem Namen in der Geschichte dieses Repositorys. Danke euch beiden: Ohne euch gäbe es kein Dorf. Probleme mit diesem Fork bitte hier melden, nicht dort.

### Lizenz

Der Code steht unter der **MIT-Lizenz**, siehe [LICENSE](LICENSE). Schriften, Texturen und fremde Modelle behalten ihre eigenen Lizenzen:

- Schriften: Yrsa und Cantarell, SIL Open Font License (`client/assets/fonts/OFL.txt`)
- Texturen (`client/assets/tex/`): lokal erzeugt mit FLUX.2 [klein] **9B** über ComfyUI (`tools/gen-*.py`). Das Modell steht unter der FLUX Non-Commercial License. Laut Lizenz sind Ausgaben keine abgeleiteten Werke, und Black Forest Labs beansprucht keine Rechte daran; ob man sie kommerziell nutzen darf, ist aber umstritten. Die Texturen fallen deshalb nicht unter die MIT-Lizenz. Für kommerzielle Nutzung erzeugt man sie mit FLUX.2 [klein] 4B (Apache 2.0) neu, indem man `unet_name` in `tools/gen-textures.py` ändert.
- Entscheidungsmodell: Jeff-1.1-Qwen-4B, CC BY-NC 4.0 (nur nichtkommerziell), nicht enthalten
- 3D-Darstellung: [three.js](https://threejs.org), MIT
- Inspiriert vom Stanford-Experiment „Generative Agents“ (Smallville) und von klassischen Aufbauspielen
- Gebaut zusammen mit [Claude Code](https://claude.com/claude-code)
