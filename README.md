# JSMusicDB

![Build and deploy](https://github.com/lucienimmink/JSMusicDB/workflows/Build%20and%20deploy/badge.svg)

**Your music collection, beautifully played, anywhere.** JSMusicDB is a fast, installable web app for the music you already own. Keep your files at home on your own computer or NAS with [node-mp3stream](https://github.com/lucienimmink/node-mp3stream), and play them from any browser, on your desktop or your phone. No subscription, no ads, no uploading your library to someone else's cloud.

[Open JSMusicDB](https://www.jsmusicdb.com/app/) · [Website](https://www.jsmusicdb.com/) · [What's new](docs/CHANGELOG.md) · [Features](docs/FEATURES.md) · [Screenshots](docs/SCREENSHOTS.md)

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="public/assets/screenshot-playing-playlist-dark.webp" /><img src="public/assets/screenshot-playing-playlist-light.webp" width="480" alt="Now playing with large album art and the playlist open next to it, with the playing track marked" /></picture>
  <picture><source media="(prefers-color-scheme: dark)" srcset="public/assets/screenshot-play-on-dark-xs.webp" /><img src="public/assets/screenshot-play-on-light-xs.webp" width="160" alt="Play on in the Now playing menu on a phone: this device, a DAC and how it is used, JSMusicDB on a phone and a computer, a TV and two speakers" /></picture>
  <picture><source media="(prefers-color-scheme: dark)" srcset="site-src/images/screenshot-plugin-material-you-dark.webp" /><img src="site-src/images/screenshot-plugin-material-you-light.webp" width="480" alt="An album page with the Material 3 Expressive skin" /></picture>
</p>

## Contents

- [Built with](#built-with)
- [Getting started](#getting-started)
- [Development server](#development-server)
- [Build](#build)
- [Checks](#checks)
- [API client](#api-client)
- [Documentation](#documentation)
- [Credits](#credits)

Only want to listen? [Open JSMusicDB](https://www.jsmusicdb.com/app/); the [install guide](https://www.jsmusicdb.com/install/) helps you set up the music server.

## Built with

JSMusicDB is a small, modern codebase that is pleasant to work on:

- **The web platform first.** Built with [Lit](https://lit.dev) web components and TypeScript, for current browsers only: URLPattern, view transitions, the Media Session API and native events instead of polyfills or a large framework.
- **Fast by design.** The app starts with about 74 KB of code and styles, gzipped; every other view is loaded when it is needed, or while the browser is idle.
- **Fully type-safe**, without `any` or `@ts-ignore`, including a node-mp3stream client generated from its [OpenAPI spec](https://github.com/lucienimmink/node-mp3stream-openapi-spec).
- **Simple state.** Shared services through `@lit/context` and typed native events, documented in [EVENTS.md](docs/EVENTS.md).
- **A shared vocabulary.** [DOMAIN.md](docs/DOMAIN.md) explains the terms the app and its code use, from album artist to scrobble.
- **Easy to run.** Vite, pnpm and Node.js 26: clone, `pnpm install`, `pnpm start`. Tests run with Vitest.

## Getting started

You need Node.js 26 (see `devEngines` in `package.json`), pnpm and a running [node-mp3stream](https://github.com/lucienimmink/node-mp3stream) server, version 7.0.0 or later. Some features need a newer one: the [changelog](docs/CHANGELOG.md) says which.

```sh
git clone --recurse-submodules https://github.com/lucienimmink/JSMusicDB.git
cd JSMusicDB
pnpm install
```

If you cloned without `--recurse-submodules`, run `git submodule update --init` to fetch the API spec.

### API keys

Add the following to your local `.env` file to use Last.fm and fanart.tv (artist photos and album covers). All three are optional. These values are built into the app's JavaScript, so anyone using your build can read them; don't put other secrets in `VITE_` variables.

```ruby
VITE_LASTFM_APIKEY=[your key]
VITE_LASTFM_SECRET=[your secret]
VITE_FANART_APIKEY=[your key]
```

## Development server

Run `pnpm start` for a dev server. Navigate to `http://localhost:5173/`. The app will automatically reload if you change any of the source files.

To work on a sign-in screen without signing out, call `toggleLogin()` (node-mp3stream), `toggleLogin('lastfm')` or `toggleLogin('listenbrainz')` in the browser console on the dev server. Call it again to close the screen. Pass `false` as the second argument, as in `toggleLogin('mp3stream', false)`, to leave out the preview banner, for example for screenshots.

The preview shows a banner with a _Close_ button. Signing in from the preview checks what you entered but saves nothing, and _Skip_ only closes the preview, so your real accounts stay as they are. Production builds leave this out.

To work on the scan progress in the header bar without a scan on your server, call `fakeScan()` in the browser console on the dev server:

| Call                  | Shows                                          |
| --------------------- | ---------------------------------------------- |
| `fakeScan(42)`        | The progress ring at 42%                       |
| `fakeScan()`          | A scan without a percentage: the spinner       |
| `fakeScan('run')`     | A scan from 0 to 100% in 10 seconds, then done |
| `fakeScan('run', 30)` | The same in 30 seconds                         |
| `fakeScan(false)`     | Done: the ring goes away                       |

It only changes what the header bar shows: the collection is not reloaded when it is done. Production builds leave this out.

## Build

Run `pnpm build` to build the project. The build artifacts will be stored in the `dist/` directory.

To keep the download small, the build leaves out what the app does not use: the older versions of the [changelog](docs/CHANGELOG.md) (_What's new_ has the 25 newest) and the readers of audio formats the app does not take. See `scripts/recent-changelog.mjs` and `scripts/unused-audio-formats.mjs`.

The build says how much code the app starts with, warns above 80 KB, alerts above 90 KB and fails above 100 KB (`scripts/start-size.mjs`).

That makes an app for the root of a server. For a folder, set `APP_BASE`, with a slash at both ends: `APP_BASE=/music/ pnpm build`. The server has to answer addresses in that folder that are not files with its `index.html`. Building and publishing www.jsmusicdb.com is in [Website and releases](docs/WEBSITE.md).

## Checks

Run `pnpm validate` before you push. It lints the API spec, checks that the generated API client is up to date, type-checks, lints and formats the code, runs the tests and checks the security rules. Run `pnpm test` for just the tests.

## API client

The node-mp3stream client types in `src/api/node-mp3stream/generated/` are generated from the spec in `api-spec/`. After updating the submodule, run `pnpm spec:generate` to regenerate them.

## Documentation

The [`docs`](docs/) folder has the rest of the documentation:

| Document                                                                       | What it covers                                                         |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------- |
| [Features](docs/FEATURES.md)                                                   | What the app does, and what is new.                                    |
| [Screenshots](docs/SCREENSHOTS.md)                                             | Every view, in light and dark, on a desktop and a phone.               |
| [Changelog](docs/CHANGELOG.md)                                                 | What changed in each release.                                          |
| [Domain language](docs/DOMAIN.md)                                              | The terms the app and its code use, from album artist to scrobble.     |
| [Style guide](docs/STYLEGUIDE.md)                                              | How the app looks, moves and reads, and how to build screens that fit. |
| [Application events](docs/EVENTS.md)                                           | The shared services, their commands and notifications.                 |
| [node-mp3stream server events](docs/SSE.md)                                    | The live events node-mp3stream sends, such as scan progress.           |
| [Writing plugins](docs/PLUGINS.md)                                             | How to make a plugin or a skin, and what it can use of the app.        |
| [Taking the screenshots](docs/TAKING-SCREENSHOTS.md)                           | The script that takes them, with the same data every time.             |
| [Website and releases](docs/WEBSITE.md)                                        | Building the website, its guides, and what goes to www.jsmusicdb.com.  |
| [App icon](docs/APP-ICON.md)                                                   | Changing the icon, and rendering it in every size.                     |
| [Plugins and skins](https://github.com/lucienimmink/jsmusicdb-plugins)         | The ones you can download, and what each does.                         |
| [node-mp3stream](https://github.com/lucienimmink/node-mp3stream#documentation) | The music server: Docker, HTTPS, Play on, uploads and more.            |
| [Code of conduct](docs/CODE_OF_CONDUCT.md)                                     | How we treat each other in this project.                               |

## Credits

JSMusicDB is made by [Lucien Immink](https://github.com/lucienimmink), with the help of:

- [Maarten Van Hoof](https://github.com/mrtnvh): a correction to the English translation ([#99](https://github.com/lucienimmink/JSMusicDB/pull/99)).
- [@rsb1813](https://github.com/rsb1813): finding the tracks of artists that share a name ([MusicDBCore #14](https://github.com/lucienimmink/MusicDBCore/pull/14)).
- [@Gary0302](https://github.com/Gary0302): skipping a track is no longer logged as an error by the server ([node-mp3stream #398](https://github.com/lucienimmink/node-mp3stream/pull/398)).

The icons of the skins are the work of others too: `ICONS.md` in the folder of each [skin](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins) names their makers and licence.
