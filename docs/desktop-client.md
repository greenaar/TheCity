[← TheCity](../README.md) · [All documents](README.md) · [Deutsch](de/desktop-client.md)

# Desktop client

The game in a window of its own, for Windows, Linux and macOS.

`desktop/` holds a small program that shows the same game in a window of its own. It asks for the fast graphics card, is not stopped by the browser's driver blocklist and keeps running smoothly in the background. The picture itself is the same as in a browser with working graphics acceleration.

## Installing

The ready-made zips are on the releases page of the repository (`desktop-v…`).

- **Windows:** unpack `TheCity-win32-x64.zip` and start `TheCity.exe`; at the first start it asks for the address of your server. It is not signed, so Windows warns once.
- **Linux:** unpack `TheCity-linux-x64.zip` and start `TheCity/thecity`. If the system forbids Chromium's sandbox, start it with `--no-sandbox`.
- **macOS:** unpack `TheCity-darwin-arm64.zip` (Apple Silicon) or `TheCity-darwin-x64.zip` (Intel) and open `TheCity.app`; at the first start it asks for the address of your server. It is not signed or notarized, so the first start is blocked: allow it in System Settings → Privacy & Security → Open Anyway, or clear the quarantine flag with `xattr -dr com.apple.quarantine TheCity.app`.

## Keys and menu

| Key | What it does |
|---|---|
| `Alt` | shows the menu: server address, size, graphics card in use (on macOS it is in the menu bar) |
| `F11` | full screen (on macOS perhaps with `Fn`) |
| `Ctrl` `+`, `Ctrl` `-`, `Ctrl` `0` | larger, smaller, normal size (`Cmd` on macOS) |
| `Ctrl` `R` | reload (`Cmd` on macOS) |

The client remembers the server, the size and the window, maximised or not.

## Good to know

- **Password for god mode and speed:** the client asks for it in a small window, like the browser does.
- **Server with a login:** if a proxy in front of the game asks for a name and password, the client asks you for them, once after every start.
- **Server not running:** the client keeps trying by itself and enters the village as soon as somebody answers.
- **Certificate you made yourself:** your computer has to trust it first, otherwise the client says that nobody vouches for it.
- **Another server for one start:** set the variable `THECITY_URL`. What you then choose in the window counts more.

## Building it yourself

This packs the same zips into `desktop/dist/`, on Linux, macOS or WSL. It needs curl, unzip, zip and either sha256sum or shasum; for Windows also Node or Bun, which put our icon and name into the program.

```bash
desktop/build.sh win32-x64       # Windows x64 (win32-arm64 also works)
desktop/build.sh linux-x64       # Linux x64 (linux-arm64 also works)
desktop/build.sh darwin-arm64    # macOS, Apple Silicon
desktop/build.sh darwin-x64      # macOS, Intel
```

CI packs `win32-x64`, `linux-x64`, `darwin-x64` and `darwin-arm64` whenever `desktop/` changes; on `main` they become a release.

`desktop/check.sh desktop/dist/TheCity-linux-x64.zip` starts the packed Linux client on an invisible screen and uses it: password, login, reloading, window. It needs xvfb and, for the maximised window, openbox. CI does the same before it packs anything.
