#!/bin/bash
#
# Install the "Toggle Light/Dark Mode" plugin into Stream Deck.
#
# Copies the plugin into Stream Deck's Plugins directory and (optionally)
# restarts Stream Deck so it picks up the change. Re-running this script
# upgrades an existing install in place.

set -euo pipefail

PLUGIN_ID="com.themcnachmans.darkmode.sdPlugin"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$PLUGIN_ID"
DEST_ROOT="$HOME/Library/Application Support/com.elgato.StreamDeck/Plugins"
DEST_DIR="$DEST_ROOT/$PLUGIN_ID"

if [ ! -d "$SRC_DIR" ]; then
  echo "error: cannot find plugin source at $SRC_DIR" >&2
  exit 1
fi

if [ ! -d "$DEST_ROOT" ]; then
  echo "error: Stream Deck plugins directory not found:" >&2
  echo "       $DEST_ROOT" >&2
  echo "       Is the Elgato Stream Deck app installed?" >&2
  exit 1
fi

# Stream Deck only reads plugin manifests at launch, so it must be quit before
# we swap files in. Quit it if it is running, and remember to relaunch later.
WAS_RUNNING=0
if pgrep -x "Stream Deck" >/dev/null 2>&1; then
  WAS_RUNNING=1
  echo "Quitting Stream Deck..."
  osascript -e 'tell application "Stream Deck" to quit' >/dev/null 2>&1 || true
  # Wait for it to actually exit.
  for _ in $(seq 1 20); do
    pgrep -x "Stream Deck" >/dev/null 2>&1 || break
    sleep 0.25
  done
fi

echo "Installing $PLUGIN_ID ..."
rm -rf "$DEST_DIR"
mkdir -p "$DEST_DIR"
cp -R "$SRC_DIR/." "$DEST_DIR/"

echo "Installed to: $DEST_DIR"

if [ "$WAS_RUNNING" -eq 1 ]; then
  echo "Relaunching Stream Deck..."
  open -a "Stream Deck" || true
else
  echo "Launch the Stream Deck app to use the plugin."
fi

cat <<'EOF'

Done. In the Stream Deck app, find "Toggle Light/Dark Mode" in the actions
list on the right, drag it onto a key, and press it.

The first press may ask macOS to let Stream Deck control "System Events"
(Automation). Allow it once and it will work silently after that.
EOF
