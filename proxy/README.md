# HTTPS and a login in front of the village

Optional and off by default. [Caddy](https://caddyserver.com) runs as one more container, gets and renews certificates by itself, and asks for a name and password.

1. In `docker-compose.yml`, take the `# ` off the `caddy` service and off `caddy_data` and `caddy_config` at the end of the file.
2. Make a hash of your password. It asks for the password twice:

   ```bash
   docker run --rm -it caddy:2 caddy hash-password
   ```
3. In `.env`:

   ```ini
   BIND_ADDR=127.0.0.1
   TRUST_PROXY=1
   SITE_ADDRESS=village.example.com
   BASIC_AUTH_USER=villager
   BASIC_AUTH_HASH='$2a$14$...'
   ```

   Keep the single quotes around the hash. Without them Compose takes the `$` signs for variables.
4. Start it:

   ```bash
   docker compose up -d
   ```

## Which address?

| `SITE_ADDRESS` | Result |
|---|---|
| `village.example.com` | HTTPS with a public certificate. The name must point to this machine, and ports 80 and 443 must be reachable from the internet. |
| `village.lan` with `tls internal` in the `Caddyfile` | HTTPS inside your own network. Browsers warn until you trust Caddy's root certificate. |
| `http://village.lan` or `:80` | Plain HTTP. Passwords can be read on the network. |

## Good to know

- **`BIND_ADDR=127.0.0.1` and `TRUST_PROXY=1` belong together.** With `TRUST_PROXY=1` the village believes the address the proxy reports. If its own port stays open, anybody can go around the login, and invent addresses to get around the lockout for wrong god-mode passwords.
- The login decides who gets in. Whoever is in can also change the speed and the settings, load and delete saves and start a new village. Only god mode has a password of its own (`data/god-password.txt`).
- The desktop client in `desktop/` cannot answer a login. Use a browser, or remove `basic_auth`.
- Your own proxy (nginx, Traefik, ...) works too. It has to pass WebSocket upgrades for `/ws` and append the visitor's address as the last entry of `X-Forwarded-For`.
