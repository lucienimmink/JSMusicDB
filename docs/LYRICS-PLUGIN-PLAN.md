# Lyrics and Karaoke as a Plugin

## Goal

Show the lyrics of the playing track over the album art on Now playing. When
the lyrics are timed, the line being sung is highlighted and the text follows
the music. A button on the player shows and hides them.

This plan says what the plugin host needs first, what the plugin does, and in
what order to build it. The [design](plugins/lyrics.md) says how the lyrics
look and behave; where the two differ, this plan is right. The work is in two
repositories: this one ("the app") and
[jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins).
node-mp3stream only has to change for part 3, which is optional.

**Status:** parts 1 and 2 are built, and tried in Chromium against a server with
made-up music and lyrics. Left to do: try it in Firefox and Safari, release the
app as 4.12.0, and then publish the plugin as 1.0.0. Part 3 is not started.

Built a little differently than planned:

- The button on the player bar has no on or off state. It always opens Now
  playing with the lyrics, as they cannot show on the bar itself.
- The plugin scrolls with `scrollTo()`. `scrollIntoView()` would also scroll
  the page around the overlay.
- On screens narrower than 768px, Now playing and the player bar have one ⋯
  menu for all buttons but play/pause and the playlist's, or the bar's close
  button. Lyrics is in that menu.

## Decisions

- **The button comes with the overlay.** A plugin lists an overlay in its
  manifest, and the app draws the button that shows and hides it, with the
  overlay's title and icon. The existing `nowPlayingActions` buttons stay as
  they are: they run something once and have no on or off.
- **The app keeps whether the lyrics show**, not the plugin. The button, the
  Escape key and the overlay can then never disagree, and every later overlay
  plugin works the same way. The choice is remembered on the device, so
  lyrics stay on for the next track and the next visit.
- **Looked up only while they show.** With the lyrics off, nothing is sent to
  LRCLIB. The button is therefore always there, also for a track that turns
  out to have no lyrics; the overlay then says so in one line and leaves the
  art visible.
- **LRCLIB first.** It needs no key and answers requests from a browser. Files
  and tags on the server come later.
- **Line by line first.** Word timings wait until there is a source that has
  them: in a small check on LRCLIB none of the 20 results for a well-known song
  had any.
- **No breaking change** to the plugin API, and **no change to the manifest
  schema**: it already has `nowPlayingOverlays`, which the app does not read
  yet. The plugin's zip installs on any node-mp3stream that has that schema.
- **Now playing only.** The large album art opened from an album page does not
  get lyrics in the first version.

## Part 1: the host (app)

| #   | Gap today                                                                                                                                                       | Change                                                                                                                                             |
| --- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A plugin cannot draw on Now playing. Its buttons there have no on or off state, and the player bar has no plugin buttons at all.                                | The `nowPlayingOverlays` extension point: `host.nowPlayingOverlays.define(id, render)`, with a toggle button on Now playing and on the player bar. |
| 2   | `host.player.currentTime()` is the position of the last update, which the player sends once a second. It can be a second behind, which is too much for karaoke. | It reads the audio element at the moment of the call. Same method, better answer.                                                                  |
| 3   | A plugin hears of a seek from the next `progress`, which may be held back for up to a second.                                                                   | A `seek` event on `host.player`, with `{ position }` in seconds, once the audio has moved.                                                         |

### 1. The overlay and its button

```js
host.nowPlayingOverlays.define('lyrics', (container, signal) => {
  host.lit.render(
    host.lit.html`<lyrics-view-1-0-0></lyrics-view-1-0-0>`,
    container,
  );
});
```

`render` works as the one for home panels: it is called each time the overlay
opens, and `signal` aborts when it closes, when the user leaves Now playing
or when the plugin stops. `host.nowPlayingOverlays.setHidden(id, hidden)`
hides the button and the overlay, as for the other extension points.

**The button**

- On Now playing it sits with love and shuffle, before the plugins' other
  buttons. It has `aria-pressed` and the `active` look that love and shuffle
  have when on.
- On the player bar it sits after shuffle. There the art is too small for
  lyrics, so it opens Now playing with the lyrics showing. Like love and
  shuffle it only shows on screens of 768px and wider; phones use the button
  on Now playing.
- Its name is the overlay's `title` from the manifest, such as _Lyrics_, in
  both states: `aria-pressed` says whether it is on.

**The overlay**

- It covers the area above the controls: the art, and the visualisation when
  that is on. The controls stay free.
- One shows at a time. Opening another plugin's overlay closes the first.
- Escape closes it, unless a dialog is open, which Escape closes first.
- It has `data-swipe-ignore` and its own `touch-action`, as swiping on the art
  otherwise changes the track or opens the playlist, and the text could not be
  scrolled. The controls below still take swipes.
- A click on the art opens the large art. While the overlay shows, its clicks
  do not reach the art.

### Where

| File                                                      | What changes                                                                                                                                                            |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/plugins/api.ts`                                      | `nowPlayingOverlays` in `PluginHost`, `seek` in `PlayerEvents`, and the comment at `currentTime()`.                                                                     |
| `src/plugins/host.ts`                                     | Registers overlays, only those in the manifest. `currentTime()` asks the player service and falls back on the last known position. Passes `seek` on.                    |
| `src/services/plugins/contributions.ts`                   | `nowPlayingOverlays()`, with `nowPlayingOverlays:` as the prefix for hidden ones, as bare ids are those of the Now playing buttons.                                     |
| `src/services/plugin-service.ts`                          | Which overlay is open, as `{plugin}:{overlay}`, kept on the device; a `change` event when it changes. An overlay of a plugin that is turned off counts as closed.       |
| `src/components/plugins/plugin-overlay-buttons.ts`        | New: the toggle buttons, rendered into the page around them as `<plugin-actions>` does. Used by both places.                                                            |
| `src/components/plugins/plugin-overlay.ts`                | New: the open overlay. Calls `render`, aborts its signal, handles Escape, and shows a message when `render` fails.                                                      |
| `src/components/now-playing/now-playing-view.ts`          | The buttons in the meta controls, the overlay in `.image-wrapper`.                                                                                                      |
| `src/components/player/player-view.ts`                    | The button after shuffle.                                                                                                                                               |
| `src/styles/now-playing.ts`, `src/styles/player.ts`       | The overlay's place, also with small art on, and the plugin icon's mask on the player bar.                                                                              |
| `src/services/player-service.ts`                          | `currentTime` from the controller, and the `seek` event.                                                                                                                |
| `src/components/player/player.ts`                         | Gives the controller `currentTime()`, through `trackTime()` so a track of a cue sheet counts from its own start. Publishes `seek` when the audio element says `seeked`. |
| `docs/PLUGINS.md`, and its copy in the plugins repository | The three changes, and `nowPlayingOverlays` next to the other extension points.                                                                                         |
| `docs/STYLEGUIDE.md`, `docs/CHANGELOG.md`                 | The toggle button; an entry under _Unreleased_.                                                                                                                         |

Tests, next to what they cover:

- an overlay that is not in the manifest is refused
- the button's state, and that it is remembered
- Escape, with and without a dialog open
- the signal aborts on closing, on leaving the page and when the plugin stops
- opening a second overlay closes the first
- `currentTime()` between two updates, and for a track of a cue sheet
- `seek` after a seek, and not while playing on

This part is added to the pending 4.12.0, so the plugin asks for `^4.12`.

## Part 2: the plugin (jsmusicdb-plugins)

```text
plugins/lyrics/
├── plugin.json
├── README.md
├── icon.svg
├── index.js    activate(): the overlay
├── lrc.js      reads LRC into lines with a time
├── lrclib.js   finds a track on LRCLIB
├── cache.js    found and not found, on host.storage
├── clock.js    which line is current, and when the next one is
├── view.js     the lyrics element
└── styles.js
```

```json
{
  "id": "lyrics",
  "name": "Lyrics",
  "version": "1.0.0",
  "description": "Shows the lyrics of the playing track, karaoke style when they are timed. While they show, it sends the artist, title, album and length to lrclib.net.",
  "author": "Lucien Immink",
  "homepage": "https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/lyrics",
  "jsmusicdb": "^4.12",
  "entry": "index.js",
  "icon": "icon.svg",
  "permissions": ["playback:read", "playback:control", "network:lrclib"],
  "contributes": {
    "nowPlayingOverlays": [{ "id": "lyrics", "title": "Lyrics" }],
    "settings": [
      {
        "key": "karaoke",
        "type": "boolean",
        "title": "Follow along with timed lyrics",
        "default": true
      },
      {
        "key": "fontSize",
        "type": "number",
        "title": "Text size",
        "min": 12,
        "max": 48,
        "step": 2,
        "default": 24
      },
      {
        "key": "offset",
        "type": "number",
        "title": "Timing offset",
        "subtitle": "In milliseconds; higher shows each line later",
        "min": -5000,
        "max": 5000,
        "step": 100,
        "default": 0
      }
    ]
  }
}
```

Two settings of the design are gone. _Show lyrics when Now playing opens_ is
what the app now remembers by itself. _Look up lyrics online_ would switch off
the only source there is, so it comes with part 3.

### Finding the lyrics

1. Look in the cache. Its key is the artist, title, album and length, not the
   track's id, so a dropped file and the same track in the collection share an
   entry.
2. Ask `https://lrclib.net/api/get` with artist, title, album and length in
   seconds.
3. On a 404, ask once more without the album. LRCLIB refuses a track it knows
   when the album has another name, as on a compilation. The length still has
   to match within about two seconds, so a live version does not get the
   studio version's timings.
4. Use `syncedLyrics` when there are any, else `plainLyrics`. When
   `instrumental` is true, say _Instrumental_.

Found lyrics are kept, up to 500 tracks, and the least recently used go first.
_Not found_ is kept for a week. A network error is not kept: the overlay says
the lyrics could not be loaded and offers _Try again_. When the track changes,
the request for the last one is aborted.

### Following the music

`clock.js` works out the current line from `host.player.currentTime()` and the
offset, and sets one timer, for the start of the next line. When the timer
goes off it reads the time again, so a stream that stalls does not run
ahead: if the line has not come yet, it waits for the rest. It starts over on
`seek`, `playback-state`, `track-change` and `visibility-change`, as browsers
slow timers down in a hidden tab. Nothing runs while the track is paused.

The script only marks the current line. Colour, size and fading are CSS
transitions, and the line scrolls to the middle with `scrollIntoView()` and
CSS `scroll-behavior`, which `prefers-reduced-motion` turns off.

- Choosing a line seeks to it, and plays on from there when the track was
  paused, as the seek bar does. Lines are buttons, so this works from the
  keyboard as well.
- Scrolling by hand stops the following for five seconds.
- Three dots fill up during a gap of more than five seconds.
- LRC files may have several times before one line, an `[offset:…]` tag, empty
  lines that end a verse, and lines out of order. `lrc.js` handles all four.

### Tests

`lrc.js`, `clock.js`, `cache.js` and `lrclib.js` are plain modules, tested in
Node with the fake host, which needs the new extension point, `currentTime()`
and `seek`. The element is tested with `test/dom.mjs`, as history's are. Lyrics
are copyrighted: the tests and docs use made-up lines, never a real song's.

## Part 3: lyrics from the server (optional)

For lyrics that LRCLIB does not have, or for a server that should not ask
outside.

- **node-mp3stream** serves the lyrics of a track: first from a `.lrc` file
  next to the audio, then from the file's tags. It needs a new endpoint in the
  API spec, such as `GET /api/lyrics/{trackId}`, answering
  `{ synced?, plain? }` or a 404.
- **The plugin** asks it first, with `host.server.fetch()`, which exists and
  adds the sign-in. An older server answers with a 404, so the plugin goes on
  to LRCLIB. The setting _Look up lyrics online_ comes with this version.
- **The app** does not change.

Word timings belong here too, as files can have them: `clock.js` then also
gives the current word, and CSS fills it.

## Order of work

1. `currentTime()` and `seek` in the app, with their tests.
2. The extension point, the overlay and the buttons, tried with a throwaway
   plugin that draws one line of text.
3. `docs/PLUGINS.md`, the style guide and the changelog.
4. The plugin's modules, then its element.
5. Try it in the browser: light and dark, phone and desktop, small art on and
   off, the visualisation on, a cue sheet, a dropped file, a seek, a stalled
   stream, and no connection.
6. Release the app, then the plugin.
7. Update [the plugin's page](plugins/lyrics.md) to say it is built.

## Risks

- **Timings that are off.** LRCLIB's lyrics are sent in by users, and some
  belong to another master. The offset setting helps for all tracks at once;
  an offset per track can follow when it turns out to be needed.
- **LRCLIB is a free service** without a promise that it stays up. Found
  lyrics are cached, and a failure never affects playback.
- **Privacy.** LRCLIB sees what plays, but only while the lyrics show. The
  description in Preferences › Plugins says so before the plugin is turned on.
- **Contrast.** Text over any album art needs a dimmed, blurred backdrop.
  Check it on light art in light mode, and with the visualisation moving
  behind it.
