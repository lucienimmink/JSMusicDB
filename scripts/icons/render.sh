#!/usr/bin/env bash
# Renders the app's icons in public/assets from the SVGs here, with Chromium
# (for its gradients) and ImageMagick (for favicon.ico).
#   icon.svg           the app icon, on the GNOME icon grid
#   icon-small.svg     for 16 and 32 pixels: larger, without the clef's depth
#   icon-maskable.svg  full bleed, the clef within the safe zone
#
# The icons are served from public/assets/icons/<version>/, as immutable
# files. A changed icon needs a new version, so browsers and installed apps
# fetch it: raise VERSION, render, and point the manifest (vite.config.js),
# index.html, the about dialog, the sign-in screen, scripts/site-images.mjs
# and site-src/index.html to the new folder.
set -euo pipefail
VERSION=v2
here=$(cd "$(dirname "$0")" && pwd)
assets="$here/../../public/assets/icons/$VERSION"
mkdir -p "$assets"
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

render() { # render <svg> <size> <png>
  local html="$work/page.html"
  printf '<html><body style="margin:0;background:transparent"><img src="file://%s" width="%s" height="%s" style="display:block"></body></html>' \
    "$here/$1" "$2" "$2" >"$html"
  chromium --headless --disable-gpu --hide-scrollbars \
    --default-background-color=00000000 --window-size="$2,$2" \
    --screenshot="$3" "file://$html" >/dev/null 2>&1
}

for size in 48 72 96 144 192 512; do
  render icon.svg "$size" "$assets/android-chrome-${size}x${size}.png"
done
render icon.svg 1024 "$assets/source-1024x1024.png"
render icon.svg 270 "$assets/mstile-150x150.png"
render icon-maskable.svg 256 "$assets/maskable_icon.png"
render icon-small.svg 16 "$assets/favicon-16x16.png"
render icon-small.svg 32 "$assets/favicon-32x32.png"
magick "$assets/favicon-16x16.png" "$assets/favicon-32x32.png" \
  "$assets/android-chrome-48x48.png" "$assets/favicon.ico"
