# Application events

The global `EventBus` has been replaced by typed services provided through
`@lit/context`, native `EventTarget`/`CustomEvent` notifications, and a few DOM
events. This document is the catalog of every former bus event and where it
lives now.

## Architecture

- **Services** live in `src/services/`. Each one is a `TypedEventTarget`: a
  native `EventTarget` whose `CustomEvent` names and `detail` payloads are typed.
  Commands are methods; notifications are events with an object payload.
- **Providing**: `<lit-musicdb>` provides one instance of each service with
  `@provide` (`src/services/contexts.ts`).
- **Consuming**: Lit components use `ServiceConsumer`
  (`src/services/service-consumer.ts`). Its `setup(service, signal)` callback
  registers listeners with an `AbortSignal`. The signal aborts when the
  component disconnects or the provider swaps the instance, so listener
  cleanup cannot drift out of sync with registration.
- **Non-component modules** (`utils/player.ts`, `utils/launch-queue.ts`,
  `utils/node-mp3stream.ts`, `routes.ts`) use the exported singleton, which is
  the same instance the root provides.

| Service             | Owns                                                              |
| ------------------- | ----------------------------------------------------------------- |
| `PlayerService`     | Playback commands and playback state notifications                |
| `SettingsService`   | Persisting settings and announcing setting changes                |
| `NavigationService` | Routing, search and dialog requests, scroll lock, page title      |
| `LibraryService`    | Collection refreshes, library scan progress and status (`scanning`, `looking-up`), SSE connection state |
| `SessionService`    | Account changes: sign-in, skip, unlink and sign-out               |
| `PluginService`     | The server's plugins, their state and what running plugins add    |
| `TargetsService`    | The devices to play on, what they play, and the chosen one        |
| `ReceiverService`   | This device as a place to play on, and to follow                  |
| `FollowService`     | The devices that play music of their own, and the one followed    |
| `UpdateService`     | Whether a new version of the app waits, and applying it           |
| `UploadService`     | Uploads to the collection, and how far they are                   |

The `<lit-player>` element owns the `<audio>` element. It attaches itself to
`PlayerService` as the `PlayerController` while it is connected, so commands
(`next()`, `togglePlayPause()`, …) reach it directly. When no player is mounted,
commands are no-ops. The exception is `startCurrentPlaylist()`: it marks the
player active, the root then renders `<lit-player>`, and the new player starts
the stored playlist itself.

While this device follows another, `<lit-follow-player>` takes its place: it is
the `PlayerController` then, sends the commands to that device, and publishes the
same notifications for what plays there. `getCurrentPlaylist()` gives the
playlist of that device, and `setCurrentPlaylist()` with
`startCurrentPlaylist()` plays there. The stored playlist and position stay.

## Catalog

Kind: **C** command, **S** shared state notification, **A** application
notification, **L** local UI interaction.

| Former event               | Kind | Producers                                                                                                      | Consumers                                                                            | Replacement                                                                                            |
| -------------------------- | ---- | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------ |
| `start-current-playlist`   | C    | album, playlists, now-playing, app init                                                                        | app (show player), player (play)                                                     | `player.startCurrentPlaylist()` + `active-change`                                                      |
| `toggle-play-pause-player` | C    | now-playing, album-details, launch queue                                                                       | player                                                                               | `player.togglePlayPause()`                                                                             |
| `previous-track`           | C    | now-playing, launch queue                                                                                      | player                                                                               | `player.previous()`                                                                                    |
| `next-track`               | C    | now-playing, launch queue                                                                                      | player                                                                               | `player.next()`                                                                                        |
| `set-position`             | C    | now-playing, album-details                                                                                     | player                                                                               | `player.setPosition(seconds)`                                                                          |
| `toggle-loved`             | C    | now-playing                                                                                                    | player                                                                               | `player.toggleLoved()`                                                                                 |
| `toggle-shuffle`           | C    | now-playing                                                                                                    | player                                                                               | `player.toggleShuffle()`                                                                               |
| `stop-player`              | S    | player                                                                                                         | app (hide player)                                                                    | `player.stopped()` → `active-change`                                                                   |
| `update-player`            | S    | player (every `timeupdate`/`progress`)                                                                         | track rows, album, album-details, now-playing, playlists                             | `track-update` `{ track, type? }`                                                                      |
| `update-track`             | S    | player (play, pause, 100 ms after start)                                                                       | home                                                                                 | `track-change` `{ track, type }`                                                                       |
| `toggle-shuffle-updated`   | S    | player                                                                                                         | now-playing                                                                          | `shuffle-change` `{ isShuffled }`                                                                      |
| `accent-color`             | S    | player                                                                                                         | now-playing                                                                          | `accent-color-change` `{ color }`                                                                      |
| `player-error`             | S    | player                                                                                                         | now-playing                                                                          | `error-change` `{ hasError }`                                                                          |
| `load-playlist`            | S    | player (continuous play)                                                                                       | playlists                                                                            | `playlist-loading`                                                                                     |
| `loaded-playlist`          | S    | player (continuous play)                                                                                       | playlists                                                                            | `playlist-loaded`                                                                                      |
| `new-playlist-length`      | S    | playlist generators, playlists (paste)                                                                         | playlists                                                                            | removed                                                                                                |
| `toggle-loved-updated`     | S    | player                                                                                                         | none (only ever unsubscribed)                                                        | removed                                                                                                |
| `toggle-setting`           | S    | settings, app (resolved theme)                                                                                 | app, player, now-playing, album, album-details, album-art, home, release-alert       | `settings.set()` / `notifyChange()` → `change` `{ setting, value, source? }`                           |
| `change-url`               | C    | search, search-bar, albums-menu, browse, playlists; app-link, view-switcher and the track menu are plain links | app                                                                                  | `navigation.navigate(path, { replace })` → the Navigation API; the app intercepts its `navigate` event |
| `navigate-to-album`        | C    | player (follow track)                                                                                          | app                                                                                  | `navigation.showTrackAlbum(track)`                                                                     |
| `toggle-menu`              | C    | header, routes, app (swipe)                                                                                    | both side-navs                                                                       | removed with the side menu in 4.5; see `search-request` and `dialog-request` below                     |
| `toggle-overflow-hidden`   | C    | album-art-overlay, track-info                                                                                  | app (toggles `noscroll`)                                                             | `navigation.setScrollLocked(locked)` (no event)                                                        |
| `change-title`             | S    | player                                                                                                         | header                                                                               | `navigation.setNowPlayingTitle()` → `title-change`                                                     |
| `refresh`                  | A    | app (service worker data update)                                                                               | home, album, albums, artist, artists, letter(s), letter-nav, years, search, settings | `library.refreshed()` → `refresh`                                                                      |
| `is-reloading`             | A    | header (scan progress)                                                                                         | settings                                                                             | `library.scanProgress()` → `scan-progress`                                                             |
| `done-reloading`           | A    | header (scan finished)                                                                                         | app, settings                                                                        | `library.scanFinished()` → `scan-finished`                                                             |
| `has-sse`                  | S    | header                                                                                                         | settings                                                                             | `library.setSseConnected()` → `sse-change`                                                             |
| `reset-server`             | A    | settings, expired refresh token                                                                                | app (show login)                                                                     | `session.changed('mp3stream')` → `account-change`                                                      |
| `reset-lastfm`             | A    | settings                                                                                                       | app (show Last.fm login)                                                             | `session.changed('lastfm')` → `account-change`                                                         |
| `open-track-modal`         | L    | track rows                                                                                                     | track info modal                                                                     | DOM `OpenTrackInfoEvent` (`bubbles`, `composed`) → app → `modal.open(track)`                           |

## Navigation requests since 4.5

The new layout added these `NavigationService` events. They never were bus
events, so they are not in the table above.

| Event            | Payload                                 | Sent by                                                    | Handled by      |
| ---------------- | --------------------------------------- | ---------------------------------------------------------- | --------------- |
| `search-request` | `{ action }`: `open`, `close`, `toggle` | `navigation.requestSearch(action)`: header (search button) | search bar      |
| `search-change`  | `{ open }`                              | `navigation.setSearchOpen(open)`: search bar               | header (toggle) |
| `search-focus`   | `{}`                                    | `navigation.focusSearchResults()`: search bar, on Enter    | search results  |
| `dialog-request` | `{ dialog, page? }`                     | `navigation.openDialog(dialog, page)`: main menu           | app (loads it)  |

`dialog` is `preferences`, `about` or `shortcuts`. The search bar catches
Ctrl+F and type-to-search itself. Old addresses such as `/settings/:page` are
mapped to a dialog by `dialogForRoute()`, and the app opens it directly.

## DOM events

Three requests and notices travel as DOM events (`bubbles`, `composed`)
instead of through a service, because the components that send them are deep
in shadow roots and need no service of their own:

| Event             | Class                | Sent by                                                              | Handled by                                       |
| ----------------- | -------------------- | -------------------------------------------------------------------- | ------------------------------------------------ |
| `open-track-info` | `OpenTrackInfoEvent` | track rows (Properties in the track menu)                            | app → `track-info-modal.open(track)`             |
| `show-toast`      | `ToastEvent`         | track rows (Calculate ReplayGain), anything else                     | `app-toast`, which listens on `window`           |
| `replaygain`      | `ReplayGainEvent`    | whatever started _Calculate ReplayGain_, once it ends                | the album page and browse view, to show the gain |

A `ToastEvent` carries its message and, optionally, `pending`: a promise for
the message to show when the work is done, and `failure`, shown when the
promise fails.

## Behaviour notes

- `track-update` is still dispatched synchronously on every audio `timeupdate`
  and `progress` event. Its cadence is unchanged, with no batching or
  throttling.
- `scan-progress`/`scan-finished` and `active-change` fire on every call, not
  only on state transitions. That matches the old bus. For example, the app
  refreshes the collection on every completed scan the header reports.
- `scan-progress` carries the status, `scanning` or `looking-up`
  (`library.scanStatus` keeps the latest). When it goes from `scanning` to
  `looking-up`, `scan-written` fires once: the scan wrote the collection, and
  the app reloads it while the MusicBrainz lookup runs on. `scan-finished`
  reloads it again, as the lookup rewrote the file. Plugins still get
  `scan-progress` and `scan-finished` without data.
- The app ignores setting changes whose `source` is itself, as it did with the
  bus `target` check, so its resolved-theme notification does not loop.
- Changes from the migration (bug fixes):
  - `album-details` re-subscribed to `update-player` on disconnect instead of
    unsubscribing. That leak is gone.
  - Refresh handlers that received the bus bag as their first argument (for
    example `artist._getAlbums(bag)`) are now called without arguments.
  - The side-nav removed its click listener when it disconnected. (The side
    menu itself is gone since 4.5.)
