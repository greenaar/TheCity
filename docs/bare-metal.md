[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/bare-metal.md)

# Running it on bare metal

The game directly on a machine, with Bun and nothing else. Prefer containers? See [Docker](docker.md).

## What you need

- [Bun](https://bun.sh) 1.4 or newer: runtime, bundler and package manager in one
- Linux or macOS; Windows probably works but is untested
- one CPU core and a few hundred MB of memory; a graphics card only on the machine you watch from
- a browser with WebGL2

## Start

```bash
git clone https://github.com/greenaar/TheCity.git thecity
cd thecity
bun install
bun run server/main.ts --no-ai
```

Open **http://localhost:8420**. The first start creates a village with 50 people in `data/`. `--no-ai` runs it on rules alone; to add models, see [Running with AI models](ai-models.md).

The server listens on all interfaces, so other devices in your network can watch too.

| Option | Meaning |
|---|---|
| `--port 8500` | another port |
| `--data /path` | another data folder, for example for a second village |
| `--lang de` | language of a new world: `en`, `de` or `pl` |
| `--fresh` | start a new village instead of loading the saved one |

> **Careful:** `--fresh` replaces the world in the data folder. Copy `world.json` first, or use **Settings → New village** in the game, which keeps the old one.

## God mode and speed

God mode and the speed buttons stay locked until there is a password. It works at once, without a restart:

```bash
echo 'choose-a-password' > data/god-password.txt
chmod 600 data/god-password.txt
```

## Keep it running

**The simple way:** `tools/run-server.sh` starts the server and brings it back after a crash; `tools/start-tmux.sh` does the same in a tmux session, for example from `@reboot` in cron. Both expect Bun in `~/.bun/bin`. The log is `server.log`.

**As a systemd service:** with the program in `/opt/thecity`, a user `thecity` and Bun in `/usr/local/bin`, put this into `/etc/systemd/system/thecity.service`:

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

- `THECITY_NO_RESPAWN=1` matters: loading a save or starting a new village ends the server, and systemd starts it again.
- For models, replace `THECITY_AI=0` with the addresses from [Running with AI models](ai-models.md).
- `god-password.txt` belongs into `/var/lib/thecity` here.

| What | Command |
|---|---|
| Is it running? | `systemctl status thecity` |
| Follow the log | `journalctl -u thecity -f` |
| State as JSON | `curl -s http://localhost:8420/health` |
| Stop (the world is saved) | `sudo systemctl stop thecity` |

## Update

```bash
git pull
bun install
```

Then restart the server. The village is saved when it stops, and goes on in the new version.

## Copy or move the world

The save game is `world.json` in the data folder. It is written every minute and when the server stops, always as a whole, so you can copy it at any time. To put a world into another installation, stop that server, copy the file there and start again. [Worlds](worlds.md#data-and-saves) lists what else is in the folder.

## Behind a reverse proxy

The server speaks plain HTTP. If others are to reach it over the internet, put a proxy with HTTPS in front that passes WebSockets through. For nginx:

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

Then start the game with `TRUST_PROXY=1`, so that the password lockout looks at the visitor's address and not at the proxy's. Set it only if nobody can reach the server directly: block port 8420 from outside with a firewall. More in [Security](security.md).

## When something is wrong

| You see | Reason and remedy |
|---|---|
| The page stays on the loading bar | the browser has no WebGL2, or its graphics acceleration is off; try `/2d` or the [desktop client](desktop-client.md) |
| The port is in use | start with `--port` and another number |
| God mode does not accept the password | the file is missing in the data folder, or the address is locked out after wrong attempts; wait a little |
| A file `world.unreadable-….json` appears | the save could not be read; the server kept it and started a new village |
| It jerks | choose lower graphics or turn shadows off, see [Watching and playing](playing.md#graphics-and-speed-of-the-display) |
