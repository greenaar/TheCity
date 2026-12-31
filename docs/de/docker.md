[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../docker.md)

# Betrieb mit Docker

Mit Docker Compose vom leeren Rechner zum laufenden Dorf, und alles, was danach kommt: Passwort, Modelle, Aktualisieren, Umziehen. Lieber direkt? Siehe [Ohne Docker](bare-metal.md).

## Was man braucht

- Docker mit Compose ab Version 2.24
- rund 2 GB freien Plattenplatz für die Images und das Entscheidungsmodell
- kein Bun, keine Modelle und keine Grafikkarte auf dem Server

## Starten

```bash
git clone <dieses Repository> thecity
cd thecity
cp .env.example .env
docker compose up -d --build
```

Dann **http://localhost:8420** öffnen. Der erste Start dauert einige Minuten, weil das Entscheidungsmodell geladen wird. Danach wartet ein neues Dorf mit 50 Leuten.

| Container | Was er tut |
|---|---|
| `thecity` | das Spiel: Simulation, Webseite und WebSocket |
| `ollaya` | das kleine Entscheidungsmodell, auf der CPU |
| `ollaya-init` | lädt dieses Modell einmal und beendet sich; „Exited (0)“ ist richtig |

### Ganz ohne KI

So läuft nur das Spiel, ohne Entscheidungsmodell und ohne Anfragen an andere Modellserver:

```bash
THECITY_AI=0 docker compose up -d --build --no-deps thecity
```

Dauerhaft geht es mit `THECITY_AI=0` in der `.env`. Dann überall, wo auf dieser Seite `up` oder `start` steht, `docker compose up -d --build --no-deps thecity` nehmen; sonst startet Compose den Modell-Container mit oder beschwert sich, dass er fehlt.

## Gott-Modus und Tempo

Gott-Modus und Tempo-Knöpfe bleiben gesperrt, bis es ein Passwort gibt. Es liegt im Datenvolume und gilt sofort, ohne Neustart:

```bash
docker compose exec thecity sh -c "printf '%s' 'passwort-waehlen' > /app/data/god-password.txt"
```

## Einstellungen

Compose liest die `.env`. Die wichtigsten Einträge:

| Eintrag | Standard | Bedeutung |
|---|---|---|
| `PORT` | `8420` | Port des Spiels |
| `THECITY_LANG` | `en` | Sprache einer **neuen** Welt: `en`, `de` oder `pl` |
| `THECITY_AI` | leer | `0` schaltet alle Modelle ab |
| `LLM_URL`, `LLM_MODEL` | OpenRouter | Textmodell |
| `DIALOG_LLM_URL` | ein Server auf dem Rechner selbst, Port 8000 | Dialogmodell |
| `JEV_URL` | der Container `ollaya` | Entscheidungsmodell |

Änderungen übernimmt `docker compose up -d`. Die ganze Liste steht unter [Einstellungen des Servers](configuration.md).

### Modelle in Docker

Nur das Entscheidungsmodell gehört zum Stapel. Die beiden anderen laufen anderswo, und für beide gibt es eine Vorgabe:

- **Texte** gehen an OpenRouter. Das braucht einen Schlüssel: `OPENAI_API_KEY` oder `LLM_API_KEY` in die `.env` eintragen, nie in Git oder einen Chat. Ohne Schlüssel schlagen die Anfragen fehl, und das Dorf schreibt mit Vorlagen.
- **Dialoge** gehen an `http://host.docker.internal:8000/v1`, einen Modellserver auf dem Rechner selbst. Splash muss dafür mit `--allowed-host host.docker.internal` gestartet werden.

Drei Dinge zum Merken:

- **Fehlt** ein Eintrag, gilt die Vorgabe; ist er **da, aber leer** (`LLM_URL=`), ist dieses Modell aus.
- Aus einem Container heraus heißt der Rechner `host.docker.internal`, nicht `localhost`.
- Für einen eigenen Entscheidungsserver `JEV_URL` setzen, zum Beispiel `http://host.docker.internal:8013`. `JEV_MODEL` muss ein Modell sein, das er kennt; `laya:multilingual` passt zu allen drei Sprachen.

Welche Modelle sich eignen, steht unter [Betrieb mit KI-Modellen](ai-models.md).

## Befehle für jeden Tag

| Was | Befehl |
|---|---|
| Läuft es? | `docker compose ps` |
| Log mitlesen | `docker compose logs -f thecity` |
| Zustand als JSON | `curl -s http://localhost:8420/health` |
| Anhalten (die Welt wird gespeichert) | `docker compose stop` |
| Wieder starten | `docker compose start` |
| Container entfernen, Welt behalten | `docker compose down` |

> **Vorsicht:** `docker compose down -v` löscht auch die Volumes und damit das Dorf.

## Aktualisieren

```bash
git pull
docker compose up -d --build
```

Das Dorf wird gespeichert, wenn der alte Container endet, und lebt in der neuen Version weiter.

## Die Welt kopieren oder umziehen

Alles liegt im Volume `thecity-data`, eingehängt unter `/app/data`. Der Spielstand ist eine einzige Datei, wird jede Minute geschrieben und lässt sich im laufenden Betrieb kopieren:

```bash
docker compose cp thecity:/app/data/world.json ./world.json
```

So kommt er in eine andere Installation:

```bash
docker compose stop thecity
docker compose cp ./world.json thecity:/app/data/world.json
docker compose up -d --no-deps thecity
```

## Hinter einem Reverse Proxy

Der Server spricht unverschlüsseltes HTTP. Sollen ihn andere über das Internet erreichen, gehört ein Proxy mit HTTPS davor; er muss WebSockets durchlassen (Pfad `/ws`). Ein Beispiel für nginx steht unter [Ohne Docker](bare-metal.md#hinter-einem-reverse-proxy).

Diese Datei neben `docker-compose.yml` lässt beide Ports auf dem Rechner selbst und sagt dem Spiel, dass es der Adresse vom Proxy trauen darf. Ohne sie träfe die Passwortsperre alle Besucher auf einmal:

```yaml
# docker-compose.override.yml
services:
  thecity:
    environment:
      TRUST_PROXY: "1"
    ports: !override
      - "127.0.0.1:8420:8420"
  ollaya:
    ports: !override
      - "127.0.0.1:11435:11435"
```

## Wenn etwas nicht stimmt

| Man sieht | Grund und Abhilfe |
|---|---|
| `thecity` startet nicht und wartet | `ollaya-init` lädt noch: `docker compose logs -f ollaya-init` |
| „port is already allocated“ | anderen `PORT` oder `OLLAYA_PORT` in die `.env` eintragen |
| Der Gott-Modus nimmt das Passwort nicht | die Datei fehlt, oder die Adresse ist nach falschen Versuchen gesperrt; kurz warten |
| Die Sprache ändert sich nicht | sie gehört zur Welt; ein neues Dorf beginnen, siehe [Welten](worlds.md#sprache) |
| Niemand redet frei | kein Text- oder Dialogmodell antwortet; `/health` zeigt, welche es tun |
