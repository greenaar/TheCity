[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/desktop-client.md)

# Desktop client

The game in a window of its own, for Windows, Linux and macOS.

`desktop/` holds a small program that shows the same game in a window of its own. It asks for the fast graphics card, is not stopped by the browser's driver blocklist and keeps running smoothly in the background. The picture itself is the same as in a browser with working graphics acceleration.

## Installing

There are no ready-made downloads here yet: [build the zip](#building-it-yourself) for your system first, it takes a minute.

- **Windows:** unpack `TheCity-win32-x64.zip` and start `TheCity.exe`; at the first start it asks for the address of your server. It is not signed, so Windows warns once.
- **Linux:** unpack `TheCity-linux-x64.zip` and start `TheCity/thecity`. If the system forbids Chromium's sandbox, start it with `--no-sandbox`.
- **macOS:** unpack `TheCity-darwin-arm64.zip` (Apple Silicon) or `TheCity-darwin-x64.zip` (Intel) and open `TheCity.app`; at the first start it asks for the address of your server. It is not signed or notarized, so the first start is blocked: allow it in System Settings → Privacy & Security → Open Anyway, or clear the quarantine flag with `xattr -dr com.apple.quarantine TheCity.app`.

## Keys and menu

`F11` toggles full screen; the application menu has the server address and the graphics card in use (on macOS the menu is in the menu bar, and F11 may need `Fn`).

## Building it yourself

This packs the zips into `desktop/dist/`, on Linux, macOS or WSL. It needs curl, unzip, zip and either sha256sum or shasum.

```bash
desktop/build.sh win32-x64       # Windows x64 (win32-arm64 also works)
desktop/build.sh linux-x64       # Linux x64 (linux-arm64 also works)
desktop/build.sh darwin-arm64    # macOS, Apple Silicon
desktop/build.sh darwin-x64      # macOS, Intel
```

CI packs `win32-x64`, `linux-x64`, `darwin-x64` and `darwin-arm64` whenever `desktop/` changes on `main`.
