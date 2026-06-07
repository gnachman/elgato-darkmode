# Toggle Light/Dark Mode — Stream Deck plugin

A tiny Elgato Stream Deck plugin that toggles the macOS system appearance
between Light and Dark with a single key press.

## Why this exists

An earlier version of this plugin was a one-shot `osascript` registered as the
plugin's runtime executable. Stream Deck expects that executable to stay alive
and connect back to it over a local WebSocket; instead, the old script flipped
the appearance and exited immediately. Stream Deck treated each exit as a crash
and relaunched the plugin every ~10 seconds, flipping Light/Dark each time, for
several minutes until it gave up. Launching the Stream Deck app would set off a
"strobing" appearance loop.

This version is a proper long-running plugin. It connects to Stream Deck, waits,
and toggles the appearance **only in response to a key press** (`keyDown`). It
never toggles at startup, so the old loop is structurally impossible.

## How it works

- `com.themcnachmans.darkmode.sdPlugin/manifest.json` declares a single action
  and runs the plugin on Stream Deck's bundled Node 20
  (`"CodePath": "plugin.js"`, `"Nodejs": {"Version": "20"}`).
- `com.themcnachmans.darkmode.sdPlugin/plugin.js` is a long-running Node process
  that:
  1. parses the `-port` / `-pluginUUID` / `-registerEvent` arguments Stream Deck
     passes on launch,
  2. opens a WebSocket to Stream Deck and registers,
  3. on each `keyDown`, runs:
     `osascript -e 'tell application "System Events" to tell appearance preferences to set dark mode to not dark mode'`

The WebSocket client (RFC 6455 handshake + frame masking/parsing) is hand-rolled
over a raw TCP socket, so the plugin has **no dependencies** — there is no
`node_modules` to install or maintain.

## Requirements

- macOS (the appearance toggle uses AppleScript via System Events)
- Elgato Stream Deck app 6.0 or newer (uses the bundled Node 20 runtime)

## Install

```sh
./install.sh
```

The script quits Stream Deck if it is running, copies the plugin into
`~/Library/Application Support/com.elgato.StreamDeck/Plugins/`, and relaunches
Stream Deck. Re-running it upgrades an existing install in place.

### Manual install

If you prefer to do it by hand:

1. Quit the Stream Deck app completely (it only reads plugins at launch).
2. Copy `com.themcnachmans.darkmode.sdPlugin` into
   `~/Library/Application Support/com.elgato.StreamDeck/Plugins/`.
3. Relaunch the Stream Deck app.

## Use

1. In the Stream Deck app, find **Toggle Light/Dark Mode** in the actions list
   on the right.
2. Drag it onto a key.
3. Press the key to toggle the system appearance.

The first press may prompt macOS to let Stream Deck control "System Events"
(Automation). Allow it once and it works silently afterward.

## Uninstall

Quit Stream Deck, then remove the plugin folder:

```sh
rm -rf "$HOME/Library/Application Support/com.elgato.StreamDeck/Plugins/com.themcnachmans.darkmode.sdPlugin"
```
