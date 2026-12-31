[← TheCity](../../README.de.md) · [Alle Dokumente](README.md) · [English](../bare-metal.md)

# Betrieb ohne Docker

Das Spiel direkt auf einem Rechner, mit Bun und sonst nichts. Lieber Container? Siehe [Docker](docker.md).

## Was man braucht

- [Bun](https://bun.sh) ab Version 1.4: Laufzeit, Bundler und Paketverwaltung in einem
- Linux oder macOS; Windows funktioniert vermutlich, ist aber ungetestet
- einen CPU-Kern und einige hundert MB Arbeitsspeicher; eine Grafikkarte nur dort, wo man zuschaut
- einen Browser mit WebGL2

## Starten

```bash
git clone https://github.com/greenaar/TheCity.git thecity
cd thecity
bun install
bun run server/main.ts --no-ai
```

Dann **http://localhost:8420** öffnen. Beim ersten Start entsteht in `data/` ein Dorf mit 50 Leuten. Mit `--no-ai` läuft es nur nach Regeln; wie Modelle dazukommen, steht unter [Betrieb mit KI-Modellen](ai-models.md).

Der Server lauscht auf allen Netzwerkschnittstellen, andere Geräte im Heimnetz können also mitschauen.

| Option | Bedeutung |
|---|---|
| `--port 8500` | anderer Port |
| `--data /pfad` | anderes Datenverzeichnis, zum Beispiel für ein zweites Dorf |
| `--lang de` | Sprache einer neuen Welt: `en`, `de` oder `pl` |
| `--fresh` | ein neues Dorf beginnen, statt das gespeicherte zu laden |

> **Vorsicht:** `--fresh` ersetzt die Welt im Datenverzeichnis. Vorher `world.json` kopieren, oder im Spiel **Einstellungen → Neues Dorf** nehmen, das hebt die alte auf.

## Gott-Modus und Tempo

Gott-Modus und Tempo-Knöpfe bleiben gesperrt, bis es ein Passwort gibt. Es gilt sofort, ohne Neustart:

```bash
echo 'passwort-waehlen' > data/god-password.txt
chmod 600 data/god-password.txt
```

## Dauerbetrieb

**Einfach:** `tools/run-server.sh` startet den Server und holt ihn nach einem Absturz zurück; `tools/start-tmux.sh` tut dasselbe in einer tmux-Sitzung, zum Beispiel per `@reboot` aus cron. Beide erwarten Bun in `~/.bun/bin`. Das Log ist `server.log`.

**Als systemd-Dienst:** Mit dem Programm in `/opt/thecity`, einem Benutzer `thecity` und Bun in `/usr/local/bin` kommt das in `/etc/systemd/system/thecity.service`:

```ini
[Unit]
Description=TheCity
After=network-online.target
Wants=network-online.target

[Service]
User=thecity
WorkingDirectory=/opt/thecity
Environment=THECITY_NO_RESPAWN=1
Environment=THECITY_AI=0
ExecStart=/usr/local/bin/bun run server/main.ts --data /var/lib/thecity --port 8420
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo install -d -o thecity -g thecity /var/lib/thecity
sudo systemctl daemon-reload
sudo systemctl enable --now thecity
```

- `THECITY_NO_RESPAWN=1` ist wichtig: Beim Laden eines Spielstands oder für ein neues Dorf beendet sich der Server, und systemd startet ihn wieder.
- Für Modelle ersetzt man `THECITY_AI=0` durch die Adressen aus [Betrieb mit KI-Modellen](ai-models.md).
- `god-password.txt` gehört hier nach `/var/lib/thecity`.

| Was | Befehl |
|---|---|
| Läuft es? | `systemctl status thecity` |
| Log mitlesen | `journalctl -u thecity -f` |
| Zustand als JSON | `curl -s http://localhost:8420/health` |
| Anhalten (die Welt wird gespeichert) | `sudo systemctl stop thecity` |

## Aktualisieren

```bash
git pull
bun install
```

Danach den Server neu starten. Das Dorf wird beim Beenden gespeichert und lebt in der neuen Version weiter.

## Die Welt kopieren oder umziehen

Der Spielstand ist `world.json` im Datenverzeichnis. Er wird jede Minute und beim Beenden geschrieben, immer als Ganzes, man kann ihn also jederzeit kopieren. Für eine andere Installation dort den Server anhalten, die Datei hineinkopieren und wieder starten. Was sonst noch im Verzeichnis liegt, steht unter [Welten](worlds.md#daten-und-spielstände).

## Hinter einem Reverse Proxy

Der Server spricht unverschlüsseltes HTTP. Sollen ihn andere über das Internet erreichen, gehört ein Proxy mit HTTPS davor, der WebSockets durchlässt. Für nginx:

```nginx
server {
    listen 443 ssl;
    server_name village.example.com;
    ssl_certificate     /etc/ssl/village/fullchain.pem;
    ssl_certificate_key /etc/ssl/village/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:8420;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_read_timeout 1h;
    }
}
```

Dann das Spiel mit `TRUST_PROXY=1` starten, damit die Passwortsperre die Adresse der Besucher nimmt und nicht die des Proxys. Nur setzen, wenn niemand den Server direkt erreicht: Port 8420 von außen mit einer Firewall sperren. Mehr unter [Sicherheit](security.md).

## Wenn etwas nicht stimmt

| Man sieht | Grund und Abhilfe |
|---|---|
| Die Seite bleibt beim Ladebalken stehen | der Browser hat kein WebGL2, oder die Grafikbeschleunigung ist aus; `/2d` oder das [Desktop-Programm](desktop-client.md) versuchen |
| Der Port ist belegt | mit `--port` und einer anderen Zahl starten |
| Der Gott-Modus nimmt das Passwort nicht | die Datei fehlt im Datenverzeichnis, oder die Adresse ist nach falschen Versuchen gesperrt; kurz warten |
| Eine Datei `world.unreadable-….json` taucht auf | der Spielstand war nicht lesbar; der Server hat ihn aufgehoben und ein neues Dorf begonnen |
| Es ruckelt | niedrigere Grafik wählen oder Schatten ausschalten, siehe [Zuschauen und Spielen](playing.md#grafik-und-leistung) |
