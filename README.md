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

### Sign-in screens (4.3)

- The node-mp3stream and Last.fm sign-in screens are redesigned in the libadwaita style: the app icon, a title and description, and the fields as rows in a rounded list, with the field name moving up once you type.
- Signing in uses round buttons, _Skip_ on the Last.fm screen included, and errors are announced to screen readers.
- The fields tell password managers what they are, so saved logins fill in correctly.
- The _What's this?_ explanation is rewritten in plain language and opens in a centred dialog that closes with its button or a click outside. It says your credentials are stored only in node-mp3stream, never in JSMusicDB.
- The sign-in screen and the _What's this?_ dialog link to the getting-started guide on the [website](https://www.arielext.org/).
- On the dev server, `toggleLogin()` shows a sign-in screen without signing out (see [Development server](#development-server)).
- The screenshots include both sign-in screens, filled in with an example account and taken before any music plays, so they show the default accent colour.

### Website (4.3)

- A new promotional website explains what JSMusicDB does, takes you on a tour of the app with screenshots in light and dark, and shows how to get started at [www.jsmusicdb.com](https://www.jsmusicdb.com), with a guide to building and hosting your own copy.
- It follows the app's libadwaita style, with its own light, dark and system theme switch, and works without JavaScript.
- Screenshots in the tour open larger in a viewer, with previous and next buttons and the arrow keys.
- `pnpm site:build` builds it into `site/`, ready to copy to a web server (see [Website](#website)).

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

These are taken with the screenshot script described [below](#screenshots-for-the-readme-and-app-manifest), in light and dark, on desktop (1920×1040) and mobile (651×951).

### Home

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-home-light.webp" width="480" alt="The home page, with recently listened tracks, recently added albums and the player bar, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-home-dark.webp" width="480" alt="The home page, with recently listened tracks, recently added albums and the player bar, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-home-light-xs.webp" width="200" alt="The home page, with recently listened tracks, recently added albums and the player bar on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-home-dark-xs.webp" width="200" alt="The home page, with recently listened tracks, recently added albums and the player bar on a phone, in dark mode" /></td>
  </tr>
</table>

### Album

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-album-light.webp" width="480" alt="An album page, with the blurred album art behind the album details and the playing track highlighted, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-album-dark.webp" width="480" alt="An album page, with the blurred album art behind the album details and the playing track highlighted, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-album-light-xs.webp" width="200" alt="An album page, with the blurred album art behind the album details and the playing track highlighted on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-album-dark-xs.webp" width="200" alt="An album page, with the blurred album art behind the album details and the playing track highlighted on a phone, in dark mode" /></td>
  </tr>
</table>

### Compact album header on scroll

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-album-scrolled-light.webp" width="480" alt="A scrolled album page, with the compact album header above the track list, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-album-scrolled-dark.webp" width="480" alt="A scrolled album page, with the compact album header above the track list, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-album-scrolled-light-xs.webp" width="200" alt="A scrolled album page, with the compact album header above the track list on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-album-scrolled-dark-xs.webp" width="200" alt="A scrolled album page, with the compact album header above the track list on a phone, in dark mode" /></td>
  </tr>
</table>

### Album art with the playing track

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-album-art-light.webp" width="480" alt="The enlarged album art, with the playing track and its progress underneath, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-album-art-dark.webp" width="480" alt="The enlarged album art, with the playing track and its progress underneath, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-album-art-light-xs.webp" width="200" alt="The enlarged album art, with the playing track and its progress underneath on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-album-art-dark-xs.webp" width="200" alt="The enlarged album art, with the playing track and its progress underneath on a phone, in dark mode" /></td>
  </tr>
</table>

### Artists

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-artists-light.webp" width="480" alt="The list of all artists, grouped by letter, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-artists-dark.webp" width="480" alt="The list of all artists, grouped by letter, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-artists-light-xs.webp" width="200" alt="The list of all artists, grouped by letter on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-artists-dark-xs.webp" width="200" alt="The list of all artists, grouped by letter on a phone, in dark mode" /></td>
  </tr>
</table>

### Artists by letter

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-letter-light.webp" width="480" alt="All artists starting with the letter D, shown as a grid of artist photos, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-letter-dark.webp" width="480" alt="All artists starting with the letter D, shown as a grid of artist photos, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-letter-light-xs.webp" width="200" alt="All artists starting with the letter D, shown as a grid of artist photos on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-letter-dark-xs.webp" width="200" alt="All artists starting with the letter D, shown as a grid of artist photos on a phone, in dark mode" /></td>
  </tr>
</table>

### All albums

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-albums-light.webp" width="480" alt="The endless list of all albums, grouped by artist, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-albums-dark.webp" width="480" alt="The endless list of all albums, grouped by artist, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-albums-light-xs.webp" width="200" alt="The endless list of all albums, grouped by artist on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-albums-dark-xs.webp" width="200" alt="The endless list of all albums, grouped by artist on a phone, in dark mode" /></td>
  </tr>
</table>

### Albums by artist

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-artist-light.webp" width="480" alt="All albums of one artist, shown as a grid of album covers, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-artist-dark.webp" width="480" alt="All albums of one artist, shown as a grid of album covers, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-artist-light-xs.webp" width="200" alt="All albums of one artist, shown as a grid of album covers on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-artist-dark-xs.webp" width="200" alt="All albums of one artist, shown as a grid of album covers on a phone, in dark mode" /></td>
  </tr>
</table>

### Years

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-years-light.webp" width="480" alt="All albums grouped by release year, newest first, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-years-dark.webp" width="480" alt="All albums grouped by release year, newest first, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-years-light-xs.webp" width="200" alt="All albums grouped by release year, newest first on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-years-dark-xs.webp" width="200" alt="All albums grouped by release year, newest first on a phone, in dark mode" /></td>
  </tr>
</table>

### Playlists

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-playlists-light.webp" width="480" alt="The playlists page, showing the current playlist, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playlists-dark.webp" width="480" alt="The playlists page, showing the current playlist, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-playlists-light-xs.webp" width="200" alt="The playlists page, showing the current playlist on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playlists-dark-xs.webp" width="200" alt="The playlists page, showing the current playlist on a phone, in dark mode" /></td>
  </tr>
</table>

### Now playing with large album art

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-playing-light.webp" width="480" alt="The now playing screen with large album art over a spectrum analyzer, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playing-dark.webp" width="480" alt="The now playing screen with large album art over a spectrum analyzer, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-playing-light-xs.webp" width="200" alt="The now playing screen with large album art on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playing-dark-xs.webp" width="200" alt="The now playing screen with large album art on a phone, in dark mode" /></td>
  </tr>
</table>

### Now playing with small album art

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-playing-small-art-light.webp" width="480" alt="The now playing screen with a full-width spectrum analyzer above a panel holding small album art, track details and controls, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playing-small-art-dark.webp" width="480" alt="The now playing screen with a full-width spectrum analyzer above a panel holding small album art, track details and controls, in dark mode" /></td>
  </tr>
</table>

### Now playing with classic LEDs

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-playing-led-light.webp" width="480" alt="The now playing screen with a classic LED-style analyzer, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playing-led-dark.webp" width="480" alt="The now playing screen with a classic LED-style analyzer, in dark mode" /></td>
  </tr>
</table>

### Settings

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-settings-light.webp" width="480" alt="The settings page, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-dark.webp" width="480" alt="The settings page, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-settings-light-xs.webp" width="200" alt="The settings page on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-dark-xs.webp" width="200" alt="The settings page on a phone, in dark mode" /></td>
  </tr>
</table>

### Update available

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-update-light.webp" width="480" alt="The settings page with a banner announcing a new version and an Update now button, and a dot on the settings icon, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-update-dark.webp" width="480" alt="The settings page with a banner announcing a new version and an Update now button, and a dot on the settings icon, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-update-light-xs.webp" width="200" alt="The settings page with a banner announcing a new version and an Update now button, and a dot on the menu button on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-update-dark-xs.webp" width="200" alt="The settings page with a banner announcing a new version and an Update now button, and a dot on the menu button on a phone, in dark mode" /></td>
  </tr>
</table>

### Sign in to node-mp3stream

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-login-light.webp" width="480" alt="The sign-in screen for node-mp3stream with username, password and server fields, filled in with example data, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-login-dark.webp" width="480" alt="The sign-in screen for node-mp3stream with username, password and server fields, filled in with example data, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-login-light-xs.webp" width="200" alt="The sign-in screen for node-mp3stream on a phone, filled in with example data, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-login-dark-xs.webp" width="200" alt="The sign-in screen for node-mp3stream on a phone, filled in with example data, in dark mode" /></td>
  </tr>
</table>

### Sign in to Last.fm

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-login-lastfm-light.webp" width="480" alt="The optional Last.fm sign-in screen with username and password fields and a Skip button, filled in with example data, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-login-lastfm-dark.webp" width="480" alt="The optional Last.fm sign-in screen with username and password fields and a Skip button, filled in with example data, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-login-lastfm-light-xs.webp" width="200" alt="The optional Last.fm sign-in screen on a phone, filled in with example data, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-login-lastfm-dark-xs.webp" width="200" alt="The optional Last.fm sign-in screen on a phone, filled in with example data, in dark mode" /></td>
  </tr>
</table>

### Connect to ListenBrainz

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-login-listenbrainz-light.webp" width="480" alt="The optional ListenBrainz screen with a user token field, a link to the ListenBrainz settings page and a Skip button, filled in with an example token, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-login-listenbrainz-dark.webp" width="480" alt="The optional ListenBrainz screen with a user token field, a link to the ListenBrainz settings page and a Skip button, filled in with an example token, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-login-listenbrainz-light-xs.webp" width="200" alt="The optional ListenBrainz screen on a phone, filled in with an example token, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-login-listenbrainz-dark-xs.webp" width="200" alt="The optional ListenBrainz screen on a phone, filled in with an example token, in dark mode" /></td>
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

To work on a sign-in screen without signing out, call `toggleLogin()` (node-mp3stream) or `toggleLogin('lastfm')` in the browser console on the dev server. Call it again to close the screen. Pass `false` as the second argument, as in `toggleLogin('mp3stream', false)`, to leave out the preview banner, for example for screenshots.

The preview shows a banner with a _Close_ button. Signing in from the preview really signs in; _Skip_ on the Last.fm screen only closes the preview. Production builds leave this out.

## Build

Run `pnpm build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Checks

Run `pnpm validate` before you push. It lints the API spec, checks that the generated API client is up to date, type-checks, lints and formats the code, runs the tests and checks the security rules. Run `pnpm test` for just the tests.

## API client

The node-mp3stream client types in `src/api/node-mp3stream/generated/` are generated from the spec in `api-spec/`. After updating the submodule, run `pnpm spec:generate` to regenerate them.

## Screenshots for the README and app manifest

The screenshots in `public/assets/` are taken with `scripts/screenshots.mjs`. It drives your installed Chrome or Edge, plays an album from your own library and saves each view in light and dark as WebP (`screenshot-<view>-<theme>.webp`): 1920×1040 for desktop and 651×951 (`-xs`) for mobile.

1. Start the dev server with `pnpm start` and keep it running.
2. Log in once: `pnpm screenshots --login` opens a Chrome window. Log in to your music server, Last.fm and ListenBrainz (or skip Last.fm and ListenBrainz); the window closes by itself once all three are saved. The session is kept in `.screenshots-profile/` (ignored by git), separate from your normal browser profile.
3. Take the screenshots: `pnpm screenshots`. It runs headless with the sound muted and logs each step; a full run takes about three minutes.

Options:

| Option                | Default                                | Purpose                                    |
| --------------------- | -------------------------------------- | ------------------------------------------ |
| `--album <path>`      | first album under _Recently added_     | Album to play, as shown in the address bar |
| `--only home,playing` | all screenshots                        | Retake only the listed views               |
| `--url <url>`         | `http://localhost:5173`                | Where the app runs                         |
| `--chrome <path>`     | Chrome or Edge in the default location | Browser to use; `CHROME_PATH` works too    |

The list of screenshots, with their route, settings and sizes, is the `SHOTS` array at the top of the script. The sign-in screens are shown with `toggleLogin()`, so they need the dev server, and are filled in with the example account in `DUMMY_LOGIN` instead of your own. They are taken first, before any music plays: the script turns off _Save playlist state_ and reloads the app, so they show the default accent colour. The theme and the settings it changes are put back when it finishes. If you add or rename screenshots, also update the `screenshots` list of the manifest in `vite.config.js` and the images above.

## Website

The promotional website for JSMusicDB lives in `site-src/`: `index.html` and `site.css`, with the screenshots and icons taken straight from `public/assets/`. Everything works without JavaScript; a small inline script only adds previous/next navigation (buttons and arrow keys) to the screenshot viewer.

Run `pnpm site:build` to build it into `site/` (ignored by git). Copy that folder to the web server as-is. The build, done by `scripts/build-site.mjs` with Vite:

- copies only the images and icons the page uses, into `site/images/` and `site/icons/`,
- minifies the stylesheet into `site/css/`,
- gives every file except `index.html` a content hash in its name, so the server can cache them for a long time (for example `Cache-Control: max-age=31536000, immutable`) while `index.html` itself is revalidated,
- uses relative URLs, so the site also works from a sub folder,
- fills in the absolute URLs that search engines and social cards need (canonical URL, Open Graph and X image, structured data) and writes `robots.txt` and `sitemap.xml`. They point to the address where the website is published, set with `SITE_URL` in your local `.env` file:

  ```ruby
  SITE_URL=https://www.example.com
  ```

  The build stops if `SITE_URL` is missing. `.env.local` or an environment variable (`SITE_URL=https://example.com/ pnpm site:build`) overrides it. It has no `VITE_` prefix, so it is never built into the app.

The page describes itself to search engines with a title and description, Open Graph and X (Twitter) tags, and JSON-LD structured data: the web app, its source code, its author and the FAQ. When you change a FAQ answer, change it in the JSON-LD in the `<head>` too.

The website's own images are in `site-src/images/`, made from the screenshots by `pnpm site:images` with your installed Chrome or Edge:

- `social-card.jpg` (1200×630): the preview shown when someone shares the site,
- smaller copies of the hero screenshots (`-960`, `-325`), so phones and the small phone mock-up don't download the full-size ones.

They are kept out of `public/` so they don't end up in the app. To work on the page, open `site-src/index.html` in a browser. After retaking screenshots, run `pnpm site:images` and rebuild the site.

The web server should also send `Strict-Transport-Security: max-age=31536000` (HSTS), which tells browsers to always use HTTPS. That is a response header, so it can't be set from the page itself.

## PWA

![Build and deploy](https://github.com/lucienimmink/JSMusicDB/workflows/Build%20and%20deploy/badge.svg)

Use [jsmusicdb](https://www.jsmusicdb.com) as frontend if you don't want to host your version.
