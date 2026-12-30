# App icon

[← README](../README.md)

The app icon is drawn in `scripts/icons/`, in the style of GNOME's app icons, with the G clef of [Noto Music](https://fonts.google.com/noto/specimen/Noto+Music) (SIL Open Font License 1.1): `icon.svg` for the app, `icon-small.svg` for the 16 and 32 pixel favicons, with a fuller tile and an outlined clef, and `icon-maskable.svg` for the maskable icon, blue to its edges. After changing one, run `scripts/icons/render.sh` to render every icon from them, with the names and sizes the app manifest and `index.html` expect. It needs Chromium and ImageMagick.

The icons are in `public/assets/icons/<version>/`, which is served as immutable for a year, like the rest of `public/assets/`. So a changed icon needs a new folder: browsers would keep the old file at the same address, and installed apps only see a new icon when the manifest names another one. Raise `VERSION` in `render.sh`, render, and point the manifest in `vite.config.js`, `index.html`, the about dialog, the sign-in screen, `scripts/site-images.mjs` and `site-src/index.html` to the new folder. Installed apps then pick up the icon the next time they start: Chrome on the desktop asks to confirm it, on Android it changes by itself, and on iOS only reinstalling the app helps.
