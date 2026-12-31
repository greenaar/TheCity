[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/security.md)

# Security

What to know before other people can reach your server.

- The server is meant for a **trusted home network**. It speaks plain HTTP and WebSocket (`ws://`), so the god-mode password can be sniffed on the network. Put HTTPS in front (e.g. a reverse proxy) before exposing it to the internet.
- The password is compared as a SHA-256 hash in constant time. After repeated failures the IP address is locked out with increasing delays. Input is length-limited and never executed, logged or passed to a model.
- Model servers should listen on `127.0.0.1` only; the scripts in `ai/` do that.
- The Compose file publishes Ollaya's port on `127.0.0.1` only. A proxy with HTTPS and a login is ready to be switched on, see [proxy/README.md](../proxy/README.md).
- Keys for model services belong in `.env`, which git ignores, and nowhere else.
