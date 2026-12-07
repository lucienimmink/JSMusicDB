# JSMusicDB

A music player and library browser for your own music collection, built with [Lit](https://lit.dev) and TypeScript as an installable web app (PWA). It plays music from a [node-mp3stream](https://github.com/lucienimmink/node-mp3stream) server and uses Last.fm, ListenBrainz, MusicBrainz and fanart.tv for scrobbling, playlists and artwork.

JSMusicDB targets current browsers only and uses the web platform directly instead of polyfills or a large framework. The code needed to start the app is about 57 KB gzipped; everything else is loaded when it's needed.

## Features

- Browse your library by letter, artist, album and year, or search it. Long lists scroll endlessly with sticky headers.
- A now playing screen with a spectrum analyzer or classic LEDs, and a compact or large album art layout.
- Playlists: the current playlist, loved and most played tracks from Last.fm, random tracks, radio by preference, artist radio, pasted playlists and your ListenBrainz _Weekly Jams_.
- Scrobbling to Last.fm and ListenBrainz, ReplayGain support and automatic recovery when a stream stalls.
- A home page with your recently listened tracks from Last.fm or ListenBrainz, recently added albums and new releases from an RSS feed.
- Light, dark and system themes. With the dynamic theme on, the accent colour follows the album art, also in the browser or app title bar.
- Installable on desktop and mobile, with shortcuts for previous, play/pause and next track.
- Updates itself: new versions are installed in the background and applied once no music is playing. Until then, a dot on the settings icon and a banner in the settings let you update right away.

## What's new in 4.x

### Server connection (4.0)

- Talks to node-mp3stream through a fully typed client, generated from the [node-mp3stream OpenAPI spec](https://github.com/lucienimmink/node-mp3stream-openapi-spec) (included as the `api-spec` git submodule).
- Access tokens are refreshed automatically, and the live event stream reconnects by itself.
- Library scans show their progress in the header.
- Streams that stall are recovered without stopping playback.
- Artist lookups on MusicBrainz are retried when they're rate-limited.

### Look and feel

- A new design inspired by GNOME's libadwaita: new icons, rounded corners and frosted glass panels that follow the light and dark theme.
- A redesigned now playing screen: the track details, album art, progress bar and controls share one glass panel, with the controls centered.
- A new seek bar with a hover preview, used in every view.
- On album pages, the album art fills the header as a faint, blurred background. Clicking the art opens it larger, with the playing track underneath.
- Switching theme is animated with a view transition, and track titles slide in when the track changes.
- Albums spanning several discs show the disc number in the current playlist.

### App updates (4.2)

- New versions install in the background and are applied once no music is playing and the app is in the background or idle, so playback is never cut off.
- The app checks for a new version every hour and each time it comes back to the foreground.
- While an update waits, a dot on the settings icon (or the menu button on small screens) and a banner in the settings let you update right away.

### Home page

- _Recently listened_ also works with only a ListenBrainz token; Last.fm is used when it's linked.
- The list is cached per account and shows at once. A track appears as soon as it's scrobbled, and is confirmed with Last.fm or ListenBrainz a few seconds later.
- Instead of asking Last.fm every 9 seconds, the list is refreshed after a scrobble, when the app comes back to the foreground, and once a minute while it's visible, to pick up listens from other devices.
- Album art in the list uses the app's own artwork lookup and cache, like everywhere else.
- _New releases_ from the RSS feed show as soon as the feed loads and disappear when the feed is cleared. Artists with a dash in their name, such as Static-X, are matched, and only `http(s)` links from the feed are used.

### Playlists

- All radio-style playlists share one generator, show how many tracks they contain, and the playlist size can be set in the settings.
- Add a ListenBrainz token in the settings to get your _Weekly Jams_ playlist.

### Under the hood

- Fully type-safe, without `any` or `@ts-ignore`.
- State is shared through `@lit/context` services instead of a custom event bus. Data loading uses `@lit/task` and animations use `@lit-labs/motion`.
- Built for current browsers, using platform features such as URLPattern, view transitions, `AbortSignal.timeout` and the Media Session API. Old polyfills are removed.
- Faster startup: the code needed to start is about 30% smaller, startup checks run in parallel, and the other views are downloaded one by one while the browser is idle.
- Built with Vite 8 and TypeScript 7 on Node.js 26, using pnpm. Production builds include source maps.

## Screenshots

These are taken with the screenshot script described [below](#screenshots-for-the-readme-and-app-manifest).

### Desktop

#### Home

![The home page in light mode, with recently listened tracks, recently added albums and the player bar](public/assets/screenshot-home-light.webp)

#### Album

![An album page in dark mode, with the blurred album art behind the album details and the playing track highlighted](public/assets/screenshot-album-dark.webp)

#### Compact album header on scroll

![A scrolled album page in dark mode, with the compact album header above the track list](public/assets/screenshot-album-scrolled-dark.webp)

#### Album art with the playing track (light)

![The enlarged album art in light mode, with the playing track and its progress underneath](public/assets/screenshot-album-art-light.webp)

#### Album art with the playing track (dark)

![The enlarged album art in dark mode, with the playing track and its progress underneath](public/assets/screenshot-album-art-dark.webp)

#### Now playing with a spectrum analyzer

![The now playing screen in light mode, with a spectrum analyzer above a glass panel holding the album art, track details and controls](public/assets/screenshot-playing-light.webp)

#### Now playing with classic LEDs

![The now playing screen in dark mode, with a classic LED-style analyzer](public/assets/screenshot-playing-led-dark.webp)

#### Artists by letter

![All artists starting with the letter D, shown as a grid of artist photos](public/assets/screenshot-letter-light.webp)

#### All albums

![The endless list of all albums, grouped by artist](public/assets/screenshot-albums-light.webp)

#### Playlists

![The playlists page, showing the current playlist](public/assets/screenshot-playlists-light.webp)

#### Update available

![The settings page in light mode with a banner announcing a new version and an Update now button, and a dot on the settings icon in the side bar](public/assets/screenshot-update-light.webp)

### Mobile

<table>
  <tr>
    <td align="center"><img src="public/assets/screenshot-home-light-xs.webp" width="200" alt="The home page on a phone" /><br />Home</td>
    <td align="center"><img src="public/assets/screenshot-album-dark-xs.webp" width="200" alt="An album page on a phone in dark mode" /><br />Album</td>
    <td align="center"><img src="public/assets/screenshot-playing-light-xs.webp" width="200" alt="The now playing screen on a phone" /><br />Now playing</td>
    <td align="center"><img src="public/assets/screenshot-letter-light-xs.webp" width="200" alt="Artists starting with the letter D on a phone" /><br />Artists by letter</td>
  </tr>
  <tr>
    <td align="center"><img src="public/assets/screenshot-albums-light-xs.webp" width="200" alt="The list of all albums on a phone" /><br />All albums</td>
    <td align="center"><img src="public/assets/screenshot-playlists-light-xs.webp" width="200" alt="The playlists page on a phone" /><br />Playlists</td>
    <td align="center"><img src="public/assets/screenshot-album-art-light-xs.webp" width="200" alt="The enlarged album art with the playing track on a phone in light mode" /><br />Album art (light)</td>
    <td align="center"><img src="public/assets/screenshot-album-art-dark-xs.webp" width="200" alt="The enlarged album art with the playing track on a phone in dark mode" /><br />Album art (dark)</td>
  </tr>
  <tr>
    <td align="center"><img src="public/assets/screenshot-update-light-xs.webp" width="200" alt="The settings page on a phone with a banner announcing a new version and a dot on the menu button" /><br />Update available</td>
  </tr>
</table>

## Getting started

You need Node.js 26 (see `.nvmrc`), pnpm and a running [node-mp3stream](https://github.com/lucienimmink/node-mp3stream) server.

```sh
git clone --recurse-submodules https://github.com/lucienimmink/JSMusicDB.git
cd JSMusicDB
pnpm install
```

If you cloned without `--recurse-submodules`, run `git submodule update --init` to fetch the API spec.

### API keys

Add the following to your local `.env` file to use Last.fm and fanart.tv. These values are built into the app's JavaScript, so anyone using your build can read them; don't put other secrets in `VITE_` variables.

```ruby
VITE_LASTFM_APIKEY=[your key]
VITE_LASTFM_SECRET=[your secret]
VITE_FANART_APIKEY=[your key]
```

## Development server

Run `pnpm start` for a dev server. Navigate to `http://localhost:5173/`. The app will automatically reload if you change any of the source files.

## Build

Run `pnpm build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Checks

Run `pnpm validate` before you push. It lints the API spec, checks that the generated API client is up to date, type-checks, lints and formats the code, runs the tests and checks the security rules. Run `pnpm test` for just the tests.

## API client

The node-mp3stream client types in `src/api/node-mp3stream/generated/` are generated from the spec in `api-spec/`. After updating the submodule, run `pnpm spec:generate` to regenerate them.

## Screenshots for the README and app manifest

The screenshots in `public/assets/` are taken with `scripts/screenshots.mjs`. It drives your installed Chrome or Edge, plays an album from your own library and saves each view in light and dark as WebP (`screenshot-<view>-<theme>.webp`): 1920×1040 for desktop and 651×951 (`-xs`) for mobile.

1. Start the dev server with `pnpm start` and keep it running.
2. Log in once: `pnpm screenshots --login` opens a Chrome window. Log in to your music server and Last.fm (or skip Last.fm); the window closes by itself once both are saved. The session is kept in `.screenshots-profile/` (ignored by git), separate from your normal browser profile.
3. Take the screenshots: `pnpm screenshots`. It runs headless with the sound muted and logs each step; a full run takes about three minutes.

Options:

| Option                | Default                                | Purpose                                    |
| --------------------- | -------------------------------------- | ------------------------------------------ |
| `--album <path>`      | first album under _Recently added_     | Album to play, as shown in the address bar |
| `--only home,playing` | all screenshots                        | Retake only the listed views               |
| `--url <url>`         | `http://localhost:5173`                | Where the app runs                         |
| `--chrome <path>`     | Chrome or Edge in the default location | Browser to use; `CHROME_PATH` works too    |

The list of screenshots, with their route, settings and sizes, is the `SHOTS` array at the top of the script. The theme and the settings it changes are put back when it finishes. If you add or rename screenshots, also update the `screenshots` list of the manifest in `vite.config.js` and the images above.

## PWA

![Build and deploy](https://github.com/lucienimmink/JSMusicDB/workflows/Build%20and%20deploy/badge.svg)

Use [jsmusicdb](https://www.jsmusicdb.com) as frontend if you don't want to host your version.
