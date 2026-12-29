# JSMusicDB

**Your music collection, beautifully played, anywhere.** JSMusicDB is a fast, installable web app for the music you already own. Keep your files at home on your own computer or NAS with [node-mp3stream](https://github.com/lucienimmink/node-mp3stream), and play them from any browser, on your desktop or your phone. No subscription, no ads, no uploading your library to someone else's cloud.

[Open JSMusicDB](https://www.jsmusicdb.com/app/) · [Website](https://www.jsmusicdb.com/) · [What's new](docs/CHANGELOG.md) · [Getting started](#getting-started)

> **New in 5.12: all your album art, ready before you need it.** _Prepare album art_, in Preferences › Library, looks up the art of all artists and albums and has it made ready, so it shows sooner. Since 5.11, art is also downloaded at the size it shows, and [visualizers](https://github.com/lucienimmink/jsmusicdb-plugins#readme) move along while your DAC plays.
>
> **New skins: Firefox and Thunderbird.** With these two there are thirteen [skins](#skins), after Android, Windows, macOS, eight Linux desktops, and now a browser and a mail app.
>
> **New in 5.10: your DAC, exclusive or shared.** The [JSMusicDB player](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/player) plays on the DAC of your computer, with your phone as the remote. Choose how in Preferences › Playback: with the DAC to itself, so it gets every bit as it is, or shared with other programs, with your equalizer if you like. It needs node-mp3stream 8.10 and player 0.6. See the [screenshots](#a-dac-exclusive-or-shared).
>
> Everything that changed is in the [changelog](docs/CHANGELOG.md).

<p align="center">
  <picture><source media="(prefers-color-scheme: dark)" srcset="public/assets/screenshot-playing-playlist-dark.webp" /><img src="public/assets/screenshot-playing-playlist-light.webp" width="480" alt="Now playing with large album art and the playlist open next to it, with the playing track marked" /></picture>
  <picture><source media="(prefers-color-scheme: dark)" srcset="public/assets/screenshot-play-on-dark-xs.webp" /><img src="public/assets/screenshot-play-on-light-xs.webp" width="160" alt="Play on in the Now playing menu on a phone: this device, a DAC and how it is used, JSMusicDB on a phone and a computer, a TV and two speakers" /></picture>
  <picture><source media="(prefers-color-scheme: dark)" srcset="site-src/images/screenshot-plugin-material-you-dark.webp" /><img src="site-src/images/screenshot-plugin-material-you-light.webp" width="480" alt="An album page with the Material 3 Expressive skin" /></picture>
</p>

## Why JSMusicDB

- **Your music, your server.** Stream your own files in full quality, FLAC included, with ReplayGain (measured for you where an album has none), no pause between tracks and automatic recovery when a stream stalls. Your sign-in stays with your own server; JSMusicDB never stores it.
- **Made for browsing.** Tabs for Home, Artists, Albums and Playlists, with the page using the full width of the window and the player floating above it. Group albums by name or year, browse in columns with artists, albums and tracks side by side, or search with Ctrl+F. Albums get large artwork from MusicBrainz, fanart.tv, Deezer and more, which you can have made ready for the whole collection at once, and the accent colour follows the album that is playing.
- **Sound the way you like it.** A parametric equalizer with presets, imported from AutoEQ or Equalizer APO, and a balance control. Plugins can add presets of their own.
- **Straight to your DAC.** The [JSMusicDB player](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/player), a small program for Windows and Linux, plays gapless at the sample rate of the file, with the app as its remote. Or share the DAC with other programs, with ReplayGain, your equalizer and the balance. Visualizers move along with it.
- **The look of your own system.** [Skins](#skins) after Android, Windows, macOS, GNOME, KDE Plasma and six more Linux desktops, and after Firefox and Thunderbird, in light and dark. The System skin picks the one that goes with your device.
- **Drop to play.** Drag files or a whole folder onto the window and they play straight away. Then add them to your collection, with the tags and ReplayGain they miss, if your server allows it.
- **A now playing screen to leave open.** Large or compact album art with the playlist beside it, in light, dark or system theme, with a spectrum analyser, classic LEDs, a spectrogram or VU meters behind it from [plugins](https://github.com/lucienimmink/jsmusicdb-plugins), or a visualizer you build yourself.
- **Playlists that write themselves.** Radio by preference, artist radio, random tracks, your loved and most played tracks from Last.fm and your ListenBrainz _Weekly Jams_. Or paste a list of tracks, or a playlist file, with the [Paste a playlist](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/paste-playlist) plugin. Start an artist radio, or love a track, from any track's menu.
- **Your listening history, where you want it.** Scrobble to Last.fm, ListenBrainz or both, and see what you played recently on the home page, next to recently added albums and new releases from an RSS feed. Look back further with the [Listening history plugin](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/history): your scrobbles over a week, a month, a year or all time, with a timeline, a listening clock and your top artists, albums and tracks.
- **Play it anywhere in the house.** Play on sends the music to a TV, speaker or receiver on your network, by Cast or DLNA, through your node-mp3stream server, to your DAC, or to the JSMusicDB app on another of your devices, so your phone becomes the remote for the app on your desktop. Follow what another of your devices already plays, to see and control it from here. The music goes on while your phone is locked, and a Cast TV shows the album art and what plays next. See the [screenshots](#play-on).
- **Feels like a native app.** Install it on desktop or mobile, control it with media keys, the lock screen and app shortcuts, and let it update itself without cutting off the song you are listening to.

## For developers

JSMusicDB is a small, modern codebase that is pleasant to work on:

- **The web platform first.** Built with [Lit](https://lit.dev) web components and TypeScript, for current browsers only: URLPattern, view transitions, the Media Session API and native events instead of polyfills or a large framework.
- **Fast by design.** The code needed to start the app is under 70 KB gzipped; every other view is loaded when it is needed, or while the browser is idle.
- **Fully type-safe**, without `any` or `@ts-ignore`, including a node-mp3stream client generated from its [OpenAPI spec](https://github.com/lucienimmink/node-mp3stream-openapi-spec).
- **Simple state.** Shared services through `@lit/context` and typed native events, documented in [EVENTS.md](docs/EVENTS.md).
- **A shared vocabulary.** [DOMAIN.md](docs/DOMAIN.md) explains the terms the app and its code use, from album artist to scrobble.
- **Easy to run.** Vite, pnpm and Node.js 26: clone, `pnpm install`, `pnpm start`. Tests run with Vitest.

See [Getting started](#getting-started) to run your own copy, and the [changelog](docs/CHANGELOG.md) for everything that changed in each release.

### Documentation

The [`docs`](docs/) folder has the rest of the documentation:

| Document                                                               | What it covers                                                         |
| ---------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| [Changelog](docs/CHANGELOG.md)                                         | What changed in each release.                                          |
| [Domain language](docs/DOMAIN.md)                                      | The terms the app and its code use, from album artist to scrobble.     |
| [Style guide](docs/STYLEGUIDE.md)                                      | How the app looks, moves and reads, and how to build screens that fit. |
| [Application events](docs/EVENTS.md)                                   | The shared services, their commands and notifications.                 |
| [node-mp3stream server events](docs/SSE.md)                            | The live events node-mp3stream sends, such as scan progress.           |
| [Writing plugins](docs/PLUGINS.md)                                     | How to make a plugin or a skin, and what it can use of the app.        |
| [Plugins and skins](https://github.com/lucienimmink/jsmusicdb-plugins) | The ones you can download, and what each does.                         |
| [Code of conduct](docs/CODE_OF_CONDUCT.md)                             | How we treat each other in this project.                               |

## Screenshots

These are taken with the screenshot script described [below](#screenshots-for-the-readme-and-app-manifest), in light and dark, on desktop (1920×1040) and mobile (412×915 at twice the pixels, below the 576px breakpoint so the phone layout shows).

### Home

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-home-light.webp" width="480" alt="The home page, with recently listened tracks, recently added albums and the floating player, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-home-dark.webp" width="480" alt="The home page, with recently listened tracks, recently added albums and the floating player, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-home-light-xs.webp" width="200" alt="The home page, with recently listened tracks, recently added albums and the floating player on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-home-dark-xs.webp" width="200" alt="The home page, with recently listened tracks, recently added albums and the floating player on a phone, in dark mode" /></td>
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

### Track properties

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-properties-light.webp" width="480" alt="The Properties dialog of the playing track: its album art above the track, audio and file details, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-properties-dark.webp" width="480" alt="The Properties dialog of the playing track: its album art above the track, audio and file details, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-properties-light-xs.webp" width="200" alt="The Properties dialog of the playing track on a phone, filling the screen, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-properties-dark-xs.webp" width="200" alt="The Properties dialog of the playing track on a phone, filling the screen, in dark mode" /></td>
  </tr>
</table>

### Track menu

Every track row ends in a ⋯ button. Its menu starts an artist radio, loves or unloves the track on Last.fm, goes to the track's album or artist, and opens its Properties.

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-track-menu-light.webp" width="480" alt="The menu of the playing track on its album page: Start artist radio, Unlove track, Go to artist and Properties, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-track-menu-dark.webp" width="480" alt="The menu of the playing track on its album page: Start artist radio, Unlove track, Go to artist and Properties, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-track-menu-light-xs.webp" width="200" alt="The menu of the playing track on its album page on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-track-menu-dark-xs.webp" width="200" alt="The menu of the playing track on its album page on a phone, in dark mode" /></td>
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

### Group albums by name or year

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-albums-menu-light.webp" width="480" alt="The ⋯ menu of Albums, open, with Group by name and Group by year, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-albums-menu-dark.webp" width="480" alt="The ⋯ menu of Albums, open, with Group by name and Group by year, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-albums-menu-light-xs.webp" width="200" alt="The ⋯ menu of Albums, open, on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-albums-menu-dark-xs.webp" width="200" alt="The ⋯ menu of Albums, open, on a phone, in dark mode" /></td>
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

### Browse with columns

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-browse-light.webp" width="480" alt="The column browser with album artists, albums and tracks side by side, filters above the artists and the albums, above the playing album and its tracks, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-browse-dark.webp" width="480" alt="The column browser with album artists, albums and tracks side by side, filters above the artists and the albums, above the playing album and its tracks, in dark mode" /></td>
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

### Search

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-search-light.webp" width="480" alt="The search bar over the header bar, with the results for an artist, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-search-dark.webp" width="480" alt="The search bar over the header bar, with the results for an artist, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-search-light-xs.webp" width="200" alt="The search bar over the header bar, with the results for an artist, on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-search-dark-xs.webp" width="200" alt="The search bar over the header bar, with the results for an artist, on a phone, in dark mode" /></td>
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

### Now playing with the playlist open

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-playing-playlist-light.webp" width="480" alt="The now playing screen with the playlist slid up below the player controls, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playing-playlist-dark.webp" width="480" alt="The now playing screen with the playlist slid up below the player controls, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-playing-playlist-light-xs.webp" width="200" alt="The now playing screen with the playlist slid up below the player controls on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playing-playlist-dark-xs.webp" width="200" alt="The now playing screen with the playlist slid up below the player controls on a phone, in dark mode" /></td>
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

### Now playing with a stereo spectrogram

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-playing-spectrogram-light.webp" width="480" alt="The now playing screen with the last seconds of the left and the right channel streaming out from the album art, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playing-spectrogram-dark.webp" width="480" alt="The now playing screen with the last seconds of the left and the right channel streaming out from the album art, in dark mode" /></td>
  </tr>
</table>

### Now playing with VU meters

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Modern</th>
    <td align="center"><img src="public/assets/screenshot-playing-vu-light.webp" width="480" alt="The now playing screen with a modern VU meter on either side of the album art, for the left and the right channel, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playing-vu-dark.webp" width="480" alt="The now playing screen with a modern VU meter on either side of the album art, for the left and the right channel, in dark mode" /></td>
  </tr>
  <tr>
    <th>Classic</th>
    <td align="center"><img src="public/assets/screenshot-playing-vu-classic-light.webp" width="480" alt="The now playing screen with an analogue VU meter with a needle on either side of the album art, for the left and the right channel, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playing-vu-classic-dark.webp" width="480" alt="The now playing screen with an analogue VU meter with a needle on either side of the album art, for the left and the right channel, in dark mode" /></td>
  </tr>
</table>

### Drop to play

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-drop-light.webp" width="480" alt="The Drop to play target while files are dragged over the window, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-drop-dark.webp" width="480" alt="The Drop to play target while files are dragged over the window, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-drop-light-xs.webp" width="200" alt="The Drop to play target while files are dragged over the window on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-drop-dark-xs.webp" width="200" alt="The Drop to play target while files are dragged over the window on a phone, in dark mode" /></td>
  </tr>
</table>

### Dropped files in their playlist

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-dropped-light.webp" width="480" alt="Dropped files in the current playlist, with a label for those that are in the collection, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-dropped-dark.webp" width="480" alt="Dropped files in the current playlist, with a label for those that are in the collection, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-dropped-light-xs.webp" width="200" alt="Dropped files in the current playlist, with a label for those that are in the collection on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-dropped-dark-xs.webp" width="200" alt="Dropped files in the current playlist, with a label for those that are in the collection on a phone, in dark mode" /></td>
  </tr>
</table>

### Skins

An album with each skin. Each is a [plugin](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins) that you add in Preferences › Plugins and choose in Preferences › Appearance.

<table>
  <tr>
    <th>Skin</th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/material-you">Material 3 Expressive</a><br />Android</th>
    <td align="center"><img src="site-src/images/skin-material-you-light.webp" width="320" alt="The top of an album page with the Material 3 Expressive skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-material-you-dark.webp" width="320" alt="The top of an album page with the Material 3 Expressive skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/fluent">Fluent</a><br />Windows</th>
    <td align="center"><img src="site-src/images/skin-fluent-light.webp" width="320" alt="The top of an album page with the Fluent skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-fluent-dark.webp" width="320" alt="The top of an album page with the Fluent skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/aqua">Aqua</a><br />macOS</th>
    <td align="center"><img src="site-src/images/skin-aqua-light.webp" width="320" alt="The top of an album page with the Aqua skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-aqua-dark.webp" width="320" alt="The top of an album page with the Aqua skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/adwaita">Adwaita</a><br />GNOME</th>
    <td align="center"><img src="site-src/images/skin-adwaita-light.webp" width="320" alt="The top of an album page with the Adwaita skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-adwaita-dark.webp" width="320" alt="The top of an album page with the Adwaita skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/breeze">Breeze</a><br />KDE Plasma</th>
    <td align="center"><img src="site-src/images/skin-breeze-light.webp" width="320" alt="The top of an album page with the Breeze skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-breeze-dark.webp" width="320" alt="The top of an album page with the Breeze skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/yaru">Yaru</a><br />Ubuntu</th>
    <td align="center"><img src="site-src/images/skin-yaru-light.webp" width="320" alt="The top of an album page with the Yaru skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-yaru-dark.webp" width="320" alt="The top of an album page with the Yaru skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/mint-y">Mint-Y</a><br />Cinnamon</th>
    <td align="center"><img src="site-src/images/skin-mint-y-light.webp" width="320" alt="The top of an album page with the Mint-Y skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-mint-y-dark.webp" width="320" alt="The top of an album page with the Mint-Y skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/greybird">Greybird</a><br />Xfce</th>
    <td align="center"><img src="site-src/images/skin-greybird-light.webp" width="320" alt="The top of an album page with the Greybird skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-greybird-dark.webp" width="320" alt="The top of an album page with the Greybird skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/menta">Menta</a><br />MATE</th>
    <td align="center"><img src="site-src/images/skin-menta-light.webp" width="320" alt="The top of an album page with the Menta skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-menta-dark.webp" width="320" alt="The top of an album page with the Menta skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/elementary">elementary</a><br />elementary OS</th>
    <td align="center"><img src="site-src/images/skin-elementary-light.webp" width="320" alt="The top of an album page with the elementary skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-elementary-dark.webp" width="320" alt="The top of an album page with the elementary skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/cosmic">COSMIC</a><br />COSMIC</th>
    <td align="center"><img src="site-src/images/skin-cosmic-light.webp" width="320" alt="The top of an album page with the COSMIC skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-cosmic-dark.webp" width="320" alt="The top of an album page with the COSMIC skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/mozilla">Firefox</a><br />The browser</th>
    <td align="center"><img src="site-src/images/skin-firefox-light.webp" width="320" alt="The top of an album page with the Firefox skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-firefox-dark.webp" width="320" alt="The top of an album page with the Firefox skin, in dark mode" /></td>
  </tr>
  <tr>
    <th><a href="https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/mozilla">Thunderbird</a><br />The mail app</th>
    <td align="center"><img src="site-src/images/skin-thunderbird-light.webp" width="320" alt="The top of an album page with the Thunderbird skin, in light mode" /></td>
    <td align="center"><img src="site-src/images/skin-thunderbird-dark.webp" width="320" alt="The top of an album page with the Thunderbird skin, in dark mode" /></td>
  </tr>
</table>

### Main menu

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-menu-light.webp" width="480" alt="The main menu, open, with the Preferences pages, Keyboard Shortcuts and About JSMusicDB, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-menu-dark.webp" width="480" alt="The main menu, open, with the Preferences pages, Keyboard Shortcuts and About JSMusicDB, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-menu-light-xs.webp" width="200" alt="The main menu, open, on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-menu-dark-xs.webp" width="200" alt="The main menu, open, on a phone, in dark mode" /></td>
  </tr>
</table>

### Preferences

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-settings-light.webp" width="480" alt="Preferences, a dialog over the page, open at Accounts, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-dark.webp" width="480" alt="Preferences, a dialog over the page, open at Accounts, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-settings-light-xs.webp" width="200" alt="Preferences on a phone, filling the screen, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-dark-xs.webp" width="200" alt="Preferences on a phone, filling the screen, in dark mode" /></td>
  </tr>
</table>

### Appearance preferences

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-settings-appearance-light.webp" width="480" alt="The Appearance page of Preferences, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-appearance-dark.webp" width="480" alt="The Appearance page of Preferences, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-settings-appearance-light-xs.webp" width="200" alt="The Appearance page of Preferences on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-appearance-dark-xs.webp" width="200" alt="The Appearance page of Preferences on a phone, in dark mode" /></td>
  </tr>
</table>

### Playback preferences

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-settings-playback-light.webp" width="480" alt="The Playback page of Preferences, with the equalizer and balance, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-playback-dark.webp" width="480" alt="The Playback page of Preferences, with the equalizer and balance, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-settings-playback-light-xs.webp" width="200" alt="The Playback page of Preferences, with the equalizer and balance on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-playback-dark-xs.webp" width="200" alt="The Playback page of Preferences, with the equalizer and balance on a phone, in dark mode" /></td>
  </tr>
</table>

### Equalizer

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-settings-equalizer-light.webp" width="480" alt="The Equalizer page of Preferences, with a preset and its curve, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-equalizer-dark.webp" width="480" alt="The Equalizer page of Preferences, with a preset and its curve, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-settings-equalizer-light-xs.webp" width="200" alt="The Equalizer page of Preferences, with a preset and its curve on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-equalizer-dark-xs.webp" width="200" alt="The Equalizer page of Preferences, with a preset and its curve on a phone, in dark mode" /></td>
  </tr>
</table>

### Equalizer bands

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-settings-equalizer-bands-light.webp" width="480" alt="The bands and preamp of the Equalizer page, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-equalizer-bands-dark.webp" width="480" alt="The bands and preamp of the Equalizer page, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-settings-equalizer-bands-light-xs.webp" width="200" alt="The bands and preamp of the Equalizer page on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-equalizer-bands-dark-xs.webp" width="200" alt="The bands and preamp of the Equalizer page on a phone, in dark mode" /></td>
  </tr>
</table>

### Play on

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-play-on-light.webp" width="480" alt="The Play on menu, with this device, a Cast TV, two DLNA devices (one not available), a DAC and how it is used and the JSMusicDB app on a phone and a computer, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-play-on-dark.webp" width="480" alt="The Play on menu, with this device, a Cast TV, two DLNA devices (one not available), a DAC and how it is used and the JSMusicDB app on a phone and a computer, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-play-on-light-xs.webp" width="200" alt="The Play on menu, with this device, a Cast TV, two DLNA devices (one not available), a DAC and how it is used and the JSMusicDB app on a phone and a computer on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-play-on-dark-xs.webp" width="200" alt="The Play on menu, with this device, a Cast TV, two DLNA devices (one not available), a DAC and how it is used and the JSMusicDB app on a phone and a computer on a phone, in dark mode" /></td>
  </tr>
</table>

### A DAC, exclusive or shared

The choice in Preferences › Playback, under _Play on_, and the equalizer and balance that a shared DAC can use.

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Exclusive</th>
    <td align="center"><img src="public/assets/screenshot-settings-play-on-light-xs.webp" width="200" alt="Preferences on a phone, with Exclusive chosen for Headphone DAC, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-play-on-dark-xs.webp" width="200" alt="Preferences on a phone, with Exclusive chosen for Headphone DAC, in dark mode" /></td>
  </tr>
  <tr>
    <th>Shared</th>
    <td align="center"><img src="public/assets/screenshot-settings-play-on-shared-light-xs.webp" width="200" alt="Preferences on a phone, with Shared chosen for Headphone DAC, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-play-on-shared-dark-xs.webp" width="200" alt="Preferences on a phone, with Shared chosen for Headphone DAC, in dark mode" /></td>
  </tr>
  <tr>
    <th>Equalizer</th>
    <td align="center"><img src="public/assets/screenshot-settings-sound-on-dac-light-xs.webp" width="200" alt="Preferences on a phone, with the equalizer, the balance and the switch Use on Headphone DAC, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-sound-on-dac-dark-xs.webp" width="200" alt="Preferences on a phone, with the equalizer, the balance and the switch Use on Headphone DAC, in dark mode" /></td>
  </tr>
</table>

### Playing on a TV

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-playing-on-device-light.webp" width="480" alt="Now playing while the music plays on the living room TV, with the tag On Living room TV, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playing-on-device-dark.webp" width="480" alt="Now playing while the music plays on the living room TV, with the tag On Living room TV, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-playing-on-device-light-xs.webp" width="200" alt="Now playing while the music plays on the living room TV, with the tag On Living room TV on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-playing-on-device-dark-xs.webp" width="200" alt="Now playing while the music plays on the living room TV, with the tag On Living room TV on a phone, in dark mode" /></td>
  </tr>
</table>

### Played from another device

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-played-from-device-light.webp" width="480" alt="Now playing in the app that another device plays on, with the pill From Android phone and its × to take the music over, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-played-from-device-dark.webp" width="480" alt="Now playing in the app that another device plays on, with the pill From Android phone and its × to take the music over, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-played-from-device-light-xs.webp" width="200" alt="Now playing in the app that another device plays on, with the pill From Android phone and its × to take the music over on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-played-from-device-dark-xs.webp" width="200" alt="Now playing in the app that another device plays on, with the pill From Android phone and its × to take the music over on a phone, in dark mode" /></td>
  </tr>
</table>

### Play on preferences

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-settings-play-on-light.webp" width="480" alt="The Play on group of the Playback preferences: Play here from other devices, and this device's name, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-play-on-dark.webp" width="480" alt="The Play on group of the Playback preferences: Play here from other devices, and this device's name, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-settings-play-on-light-xs.webp" width="200" alt="The Play on group of the Playback preferences: Play here from other devices, and this device's name on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-settings-play-on-dark-xs.webp" width="200" alt="The Play on group of the Playback preferences: Play here from other devices, and this device's name on a phone, in dark mode" /></td>
  </tr>
</table>

### On the TV

<img src="public/assets/screenshot-cast-receiver.webp" width="720" alt="The JSMusicDB screen on a Cast TV: the album art, the track, the artist and album, the progress and the next track" />

### About

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-about-light.webp" width="480" alt="The About dialog, with the app icon, version and links, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-about-dark.webp" width="480" alt="The About dialog, with the app icon, version and links, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-about-light-xs.webp" width="200" alt="The About dialog on a phone, filling the screen, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-about-dark-xs.webp" width="200" alt="The About dialog on a phone, filling the screen, in dark mode" /></td>
  </tr>
</table>

### Keyboard shortcuts

<table>
  <tr>
    <th></th>
    <th>Light</th>
    <th>Dark</th>
  </tr>
  <tr>
    <th>Desktop</th>
    <td align="center"><img src="public/assets/screenshot-shortcuts-light.webp" width="480" alt="The Keyboard Shortcuts dialog, with the shortcuts in groups, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-shortcuts-dark.webp" width="480" alt="The Keyboard Shortcuts dialog, with the shortcuts in groups, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-shortcuts-light-xs.webp" width="200" alt="The Keyboard Shortcuts dialog on a phone, filling the screen, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-shortcuts-dark-xs.webp" width="200" alt="The Keyboard Shortcuts dialog on a phone, filling the screen, in dark mode" /></td>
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
    <td align="center"><img src="public/assets/screenshot-update-light.webp" width="480" alt="Preferences with a banner announcing a new version and a Restart button, and a dot on the main menu button, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-update-dark.webp" width="480" alt="Preferences with a banner announcing a new version and a Restart button, and a dot on the main menu button, in dark mode" /></td>
  </tr>
  <tr>
    <th>Mobile</th>
    <td align="center"><img src="public/assets/screenshot-update-light-xs.webp" width="200" alt="Preferences with a banner announcing a new version and a Restart button on a phone, in light mode" /></td>
    <td align="center"><img src="public/assets/screenshot-update-dark-xs.webp" width="200" alt="Preferences with a banner announcing a new version and a Restart button on a phone, in dark mode" /></td>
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

## Checks

Run `pnpm validate` before you push. It lints the API spec, checks that the generated API client is up to date, type-checks, lints and formats the code, runs the tests and checks the security rules. Run `pnpm test` for just the tests.

## API client

The node-mp3stream client types in `src/api/node-mp3stream/generated/` are generated from the spec in `api-spec/`. After updating the submodule, run `pnpm spec:generate` to regenerate them.

## Screenshots for the README and app manifest

The screenshots in `public/assets/` are taken with `scripts/screenshots.mjs`. It drives your installed Chrome or Edge, plays "Arcana" from Epica's _Aspiral_ (or another track you choose) from your own library and saves each view in light and dark as WebP (`screenshot-<view>-<theme>.webp`): 1920×1040 for desktop and 412×915 (`-xs`, 20:9, at twice the pixels) for mobile, narrower than the 576px breakpoint so phones get their own layout.

1. Start the dev server with `pnpm start` and keep it running.
2. Log in once: `pnpm screenshots --login` opens a Chrome window. Log in to your music server, Last.fm and ListenBrainz (or skip Last.fm and ListenBrainz); the window closes by itself once all three are saved. The session is kept in `.screenshots-profile/` (ignored by git), separate from your normal browser profile.
3. Install the Spectrum analyser and VU meters plugins on your music server: Now playing shows them.
4. Take the screenshots: `pnpm screenshots`. It runs headless with the sound muted and logs each step; a full run takes about three minutes.

Options:

| Option                | Default                                | Purpose                                                                              |
| --------------------- | -------------------------------------- | ------------------------------------------------------------------------------------ |
| `--album <name>`      | `Aspiral`                              | Album to play, found with the app's search; or its path, as shown in the address bar |
| `--artist <name>`     | `Epica`                                | Artist of that album                                                                 |
| `--track <title>`     | `Arcana`                               | Track of that album to start at                                                      |
| `--only home,playing` | all screenshots                        | Retake only the listed views                                                         |
| `--size narrow`       | both sizes                             | Retake only the phone screenshots, or only the `wide` ones                           |
| `--drop <folder>`     | none                                   | Folder with an album, for the views of dropped files; without it they are left out   |
| `--output <folder>`   | `public/assets`                        | Where to save them, to compare with the ones in `public/assets/`                     |
| `--url <url>`         | `http://localhost:5173`                | Where the app runs                                                                   |
| `--chrome <path>`     | Chrome or Edge in the default location | Browser to use; `CHROME_PATH` works too                                              |

The list of screenshots, with their route, settings and sizes, is the `SHOTS` array at the top of the script. The sign-in screens are shown with `toggleLogin()`, so they need the dev server, and are filled in with the example account in `DUMMY_LOGIN` instead of your own. They are taken first, before any music plays: the script turns off _Save playlist state_ and reloads the app, so they show the default accent colour. The theme and the settings it changes are put back when it finishes. The screen of a Cast TV (`cast-receiver`, 1920×1080 and the same in both themes) is the receiver's own page from `site-src/cast/`, with a stand-in for Google's Cast SDK that plays the same track. After each navigation it waits until the network has been quiet for half a second, at most 8 seconds; the audio stream, which stays open while music plays, does not count. If you add or rename screenshots, also update the `screenshots` list of the manifest in `vite.config.js` and the images above.

### The same data every time

A screenshot should only change when the app does, so you can spot a regression by comparing a new run with the committed ones. `scripts/screenshots-mocks.mjs` therefore gives the app fixed data:

- **Last.fm and ListenBrainz** are not asked about your account: recently listened and loved tracks are made up, as are the numbers for the history plugin. Nothing is scrobbled during a run either. Link Last.fm with `--login`, as the home page uses its data.
- **The date** is always 19 December 2026, 21:00, in the Amsterdam time zone.
- **Albums added to your collection after that date** are left out. If you remove or retag older ones, the screenshots do change.
- **Play on** lists made-up devices: a Cast TV, two DLNA devices, the JSMusicDB app on a phone and a computer, and the DAC player. Your server's own devices are left out, and every call to a device is answered without reaching the server. The app runs as the installed app, so it lists other JSMusicDB apps and can be played on; its registration is answered too, so none of your devices sees it.
- **The playing track** is held at one minute, fully loaded, and the visualizers get the same sound every time. Only the stereo spectrogram needs one that changes, so its screenshots differ a little from run to run.

Album art still comes from your server and the online sources.

## App icon

The app icon is drawn in `scripts/icons/`, in the style of GNOME's app icons, with the G clef of [Noto Music](https://fonts.google.com/noto/specimen/Noto+Music) (SIL Open Font License 1.1): `icon.svg` for the app, `icon-small.svg` for the 16 and 32 pixel favicons, with a fuller tile and an outlined clef, and `icon-maskable.svg` for the maskable icon, blue to its edges. After changing one, run `scripts/icons/render.sh` to render every icon from them, with the names and sizes the app manifest and `index.html` expect. It needs Chromium and ImageMagick.

The icons are in `public/assets/icons/<version>/`, which is served as immutable for a year, like the rest of `public/assets/`. So a changed icon needs a new folder: browsers would keep the old file at the same address, and installed apps only see a new icon when the manifest names another one. Raise `VERSION` in `render.sh`, render, and point the manifest in `vite.config.js`, `index.html`, the about dialog, the sign-in screen, `scripts/site-images.mjs` and `site-src/index.html` to the new folder. Installed apps then pick up the icon the next time they start: Chrome on the desktop asks to confirm it, on Android it changes by itself, and on iOS only reinstalling the app helps.

## Website

The promotional website for JSMusicDB lives in `site-src/`: `index.html` and `site.css`, with the screenshots and icons taken straight from `public/assets/`. Everything works without JavaScript; small inline scripts only remember the chosen theme (`site-theme` in `localStorage`) and add previous/next navigation (buttons and arrow keys) to the screenshot viewer.

Run `pnpm site:build` to build it into `site/` (ignored by git). It goes online with the app, see [One address for both](#one-address-for-both). The build, done by `scripts/build-site.mjs` with Vite:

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

The website's own images are in `site-src/images/`, made from the screenshots by `pnpm site:images` with your installed Chrome or Edge, and [ffmpeg](https://ffmpeg.org/):

- `social-card.jpg` (1200×630): the preview shown when someone shares the site,
- smaller copies of the hero screenshots (`-960`, `-325`), so phones and the small phone mock-up don't download the full-size ones,
- `skin-*` and `dac-*`: parts of screenshots, for the cards about skins and about a DAC. Those of the skins come from the [jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins) repository, in a folder next to this one,
- an `.avif` copy of every screenshot on the page, about 40% smaller than the WebP. `site-src/index.html` only names the WebP: the build adds the AVIF for browsers that can show it, and stops if a copy is missing.

The `screenshot-plugin-*` images there are copies of those in `docs/screenshots/` in the [jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins) repository. `pnpm site:images` copies them again, if that repository is next to this one.

They are kept out of `public/` so they don't end up in the app. To work on the page, open `site-src/index.html` in a browser. After retaking screenshots, run `pnpm site:images` and rebuild the site.

### Guides

Next to the home page there are `/whats-new/`, with the news of each version, and guides: `/install/`, `/plugins/`, `/play-on/` and `/scrobbling/`. Each is a folder in `site-src/` with an `index.html` that only has its own title, description and text. The build takes the header bar, footer, icons and social card from the home page, where a `<!-- shared:… -->` comment says so (`scripts/site-pages.mjs`), and adds the canonical URL and breadcrumb. So look at a guide after `pnpm site:build`, not straight from `site-src/`.

For a new guide, add its folder to `GUIDES` in `scripts/site-pages.mjs`, which also puts it in `sitemap.xml`, and link to it from the menu and the footer in `site-src/index.html`. The build marks the page you are on in the menu. Run `pnpm site:images` when it shows a screenshot the site didn't have yet.

### What's new

The banner on the home page names the newest feature, which has the first section of `site-src/whats-new/index.html`. The section `#new` on the home page shows the one that most visitors care about, which may be an older one: it is about skins now.

### One address for both

[www.jsmusicdb.com](https://www.jsmusicdb.com/) has the website at the root, the app at `/app/` and the Cast receiver at `/cast/`. `pnpm build:deploy` (`scripts/build-deploy.mjs`) builds all of it into `deploy/` (ignored by git), and each release puts that on Netlify. A change to only the website needs no release: `pnpm site:deploy` publishes just that, and keeps the app that is live as it is, so nobody gets an update of it. It needs `NETLIFY_SITE_ID` and `NETLIFY_AUTH_TOKEN` in `.env`. Commit the website too, or the next release puts the old one back.

`pnpm bzd` builds and publishes both from the working folder, so only use it without unfinished changes to the app.

`deploy-src/` has what only that address needs:

- `netlify.toml`: which addresses are the app's, `noindex` for the app, and HSTS. How long files are cached is in `_headers`, which the build writes,
- `404.html`,
- `sw.js`: clears up the service worker of the app from when it was at the root. Keep it, as someone may open the app again after a long time.

The app and the website share an origin, and so the browser's storage: don't put third-party scripts on the website, as they could read the app's sign-in.

Hosting the app yourself takes none of this: `pnpm build` makes an app for the root of a server. For a folder, set `APP_BASE`, with a slash at both ends: `APP_BASE=/music/ pnpm build`. The server has to answer addresses in that folder that are not files with its `index.html`.

## PWA

![Build and deploy](https://github.com/lucienimmink/JSMusicDB/workflows/Build%20and%20deploy/badge.svg)

Use [JSMusicDB](https://www.jsmusicdb.com/app/) as frontend if you don't want to host your version.

## Credits

JSMusicDB is made by [Lucien Immink](https://github.com/lucienimmink), with the help of:

- [Maarten Van Hoof](https://github.com/mrtnvh): a correction to the English translation ([#99](https://github.com/lucienimmink/JSMusicDB/pull/99)).
- [@rsb1813](https://github.com/rsb1813): finding the tracks of artists that share a name ([MusicDBCore #14](https://github.com/lucienimmink/MusicDBCore/pull/14)).
- [@Gary0302](https://github.com/Gary0302): skipping a track is no longer logged as an error by the server ([node-mp3stream #398](https://github.com/lucienimmink/node-mp3stream/pull/398)).

The icons of the skins are the work of others too: `ICONS.md` in the folder of each [skin](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins) names their makers and licence.
