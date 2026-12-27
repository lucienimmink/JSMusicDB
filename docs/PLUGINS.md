# Writing a plugin

A plugin adds pages, a panel on the home page, buttons, overlays and
visualizers on Now playing or behaviour without UI to JSMusicDB. It is a zip that the owner of a
node-mp3stream server uploads in Preferences › Plugins. Everyone who signs in
to that server can then use it.

This page is for people writing plugins. The server's
endpoints are in the [API spec](../api-spec/openapi.yaml).

Working plugins, and the tools to validate, test and build them, are in the
[jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins) repository:

- **starter**: a page, a home panel, a Now playing button, settings and
  storage.
- **webhook-scrobbler**: no UI at all; it listens to scrobbles and posts them
  to a URL from its settings.
- **loudness**: the equalizer, switched from a Now playing button.
- **lyrics**: an overlay on Now playing that follows the music.
- **material-you**, **fluent**, **aqua**, **adwaita**, **breeze**, **yaru** and more: skins,
  which are only CSS. **system** chooses between them by the system the app runs on.
- **spectrum-analyser** and **vu-meters**: visualizers on Now playing, the
  first on a canvas, the second with SVG and CSS.
- **biography** and **manual-scrobbling**: complete plugins, with tests.

## A plugin

A folder with a `plugin.json` and an ES module:

```text
starter/
├── plugin.json
├── index.js
└── icon.svg
```

In jsmusicdb-plugins, `pnpm build starter` writes
`dist/other/starter-1.0.0.zip`, ready to upload: the zips are grouped by type, in
`skins`, `visualizers` and `other`. To update many at once, choose `dist/` with
**Choose folder** in Preferences › Plugins: it looks in the subfolders too, takes
the newest version of each plugin and skips versions that are the same as or
lower than the installed one. Here, `pnpm plugin:zip <folder>`
does the same for any plugin folder, into `dist-plugins/`. Allowed files are `.js`,
`.css`, `.json`, `.svg`, `.png`, `.webp`, `.woff2`, `.txt` and `.md`.

### `plugin.json`

```json
{
  "id": "starter",
  "name": "Starter",
  "version": "1.0.0",
  "description": "What it does, in a sentence.",
  "author": "Jane Doe",
  "homepage": "https://example.com/starter",
  "jsmusicdb": "^4.7 || ^5.0",
  "entry": "index.js",
  "icon": "icon.svg",
  "permissions": ["library:read", "playback:control"],
  "contributes": {
    "pages": [{ "path": "/", "title": "Starter" }],
    "homePanels": [{ "id": "plays", "title": "Played with Starter" }],
    "nowPlayingActions": [
      { "id": "remember", "title": "Remember this track", "icon": "icon.svg" }
    ],
    "settings": [
      {
        "type": "choice",
        "key": "greeting",
        "title": "Greeting",
        "options": ["Hello", "Hi"],
        "default": "Hello"
      }
    ]
  }
}
```

- `id`: lowercase letters, digits and dashes. It prefixes the plugin's
  routes (`/plugins/{id}/…`), its custom element names and its storage.
- `version`: a semantic version. Upload a new version to update a plugin.
- `jsmusicdb`: the versions of JSMusicDB the plugin works with, such as
  `^4.7 || ^5.0`. The plugin API's version is always the app's own version
  (`5.0.1` now), so name the release that added what the plugin uses. The
  app skips a plugin whose range does not include its version and says so in
  Preferences. A range such as `^4.7` stops before 5.0.0: add `|| ^5.0` once
  the plugin works with 5.0, which changed track ids and added track fields
  (see [Playback](#playback-hostplayer)) but kept the rest of the API.
- `entry`: the module the app imports.
- `permissions`: what the plugin uses, shown in Preferences. Except for the
  equalizer's and `accounts:read`, they are **not enforced** yet; see [Trust](#trust).
- `contributes`: what the plugin adds. The app shows menu entries and
  settings from it before the plugin's code has loaded. A plugin can only
  define what is listed here.

The server checks the manifest against the `PluginManifest` schema in the
[API spec](../api-spec/openapi.yaml) when the zip is uploaded, and lists
every problem it finds.

### The entry module

```js
export async function activate(host) {
  host.player.on('track-change', ({ track }) => {
    console.log('Now playing', track.title);
  });
}

// optional
export function deactivate() {}
```

The app calls `activate(host)` once the app is usable, never before. It has
10 seconds; a plugin that throws or takes longer is marked _failed_ in
Preferences › Plugins, with its error, and the rest of the app carries on.

Every listener a plugin adds through `host` stops by itself when the plugin
is turned off, updated or removed. For anything else, use `host.signal`:

```js
setInterval(check, 60_000); // wrong: keeps running after the plugin stops
const timer = setInterval(check, 60_000);
host.signal.addEventListener('abort', () => clearInterval(timer));
```

## The host

`host` is the whole API. Its types are in
[`src/plugins/api.ts`](../src/plugins/api.ts). Everything it hands out is a
plain copy: changing a track object a plugin received changes nothing in the
app.

### Lifecycle

`host.on(type, listener, { signal })`, which returns a function to stop:

| Event               | Payload                                                |
| ------------------- | ------------------------------------------------------ |
| `ready`             | `{}`: `activate()` finished                            |
| `account-change`    | `{ account }`: `mp3stream`, `lastfm` or `listenbrainz` |
| `visibility-change` | `{ visible }`                                          |
| `theme-change`      | `{ theme }`: `light` or `dark`, as shown               |
| `navigate`          | `{ path }`                                             |
| `library-refresh`   | `{}`: the collection was loaded again                  |
| `scan-progress`     | `{}`                                                   |
| `scan-finished`     | `{}`                                                   |

### Playback: `host.player`

Events, with `host.player.on(…)`:

| Event             | Payload                                                            |
| ----------------- | ------------------------------------------------------------------ |
| `track-change`    | `{ track }`, once per new track                                    |
| `playback-state`  | `{ state }`: `playing`, `paused` or `stopped`                      |
| `progress`        | `{ position, duration }` in seconds, once a second                 |
| `seek`            | `{ position }` in seconds, once the audio is there. Since API 4.12 |
| `playlist-loaded` | `{}`                                                               |
| `scrobble`        | `{ track, loved, listenedAt }`                                     |
| `target-change`   | `{ target }`: the music moved to a device, or back. Since API 5.1  |

Commands: `play()`, `pause()`, `togglePlayPause()`, `previous()`, `next()`,
`seek(seconds)`, `playTracks(ids, { start, name })`, `queueTracks(ids)`.
State: `state`, `currentTrack()`, `currentTime()`, `target`.

Since API 5.1, the music can play on a device on the network, such as a TV or
a speaker, with **Play on**. `target` is that device, `{ id, name, type }`
with `type` `cast` or `dlna` (since API 5.2 also `jsmusicdb`: the JSMusicDB
app on another device of the same account), or `undefined` while the music
plays on this device. Everything else works the same while a device plays: the events, the
state, `currentTime()` and the commands follow the device. Visualizers get no
audio then, as when the music pauses.

The app can also follow what another JSMusicDB app plays of its own. The events,
the state and the commands are about that device then, and `playTracks()` plays
there. There are no `scrobble` events, as that device scrobbles, `target` is
`undefined`, and `queueTracks()` fails.

Since API 4.12, `currentTime()` is where the audio is at that moment. Before, it
was the position of the last `progress`, up to a second old. To follow the music
closely, set a timer for the next thing to happen, and read `currentTime()`
again when it goes off and on `seek` and `playback-state`.

A track:

```js
{
  id,          // 16 hex characters (since API 5.0)
  title,
  artist,      // the track's artist as shown: "A feat. B"
  artists,     // the names of its artists, in order (since API 5.0)
  albumArtist, // the album's artist as shown: "A & B"
  album, year, number, disc,
  duration,    // seconds
  type,        // mp3, flac, …
  file,        // its path in the library on the server
  mbid,        // the album's MusicBrainz id, when known
  trackMbid,   // the MusicBrainz release track id, when known (since API 5.0)
  path,        // its album's page in the app
}
```

Track ids changed in API 5.0, with the move to node-mp3stream 7's
collection: they are 16 hex characters now. An id saved before still works:
`library.track(id)` and the ids given to `show()` or the playback calls find
the track by an old id too, and the track comes back with its new id. Save
that one in its place.

### Library: `host.library`

Read-only, all async: `search(query)` (artists, albums and tracks),
`artists()`, `artist(name)`, `albums(artist?)`, `album(artist, name)`,
`tracks(artist, album)`, `track(id)`. Artists and albums carry their `path`
in the app, to link to.

`match(queries)` finds many at once by name, such as a list from Last.fm.
Since API 4.11. Each answer is at the place of its question, and `undefined`
when it is not in the collection:

```js
const [artist, album, track] = await host.library.match([
  { artist: 'Radiohead' },
  { artist: 'Radiohead', album: 'OK Computer' },
  { artist: 'Radiohead', track: 'Airbag' },
]);
```

Since 5.5.2 a track is also found as a guest on a compilation, and without its
accents, punctuation or a suffix such as "(Remastered)". Give an `album` along
with the `track` to pick between several.

### Pages: `host.pages`

A page is a custom element whose name starts with the plugin's id:

```js
class StarterPage extends host.lit.LitElement {
  render() {
    return host.lit.html`<p>Hello</p>`;
  }
}
if (!customElements.get('starter-page')) {
  customElements.define('starter-page', StarterPage);
}
host.pages.define('/', { element: 'starter-page' });
```

- The page with `path` `/` is at `/plugins/{id}`; `/stats` is at
  `/plugins/{id}/stats`.
- A path can be a
  [`URLPattern`](https://developer.mozilla.org/en-US/docs/Web/API/URL_Pattern_API),
  such as `/{:period}?`, for a page with its state in the address. Since API
  4.11. Define it with the same path as in the manifest. The app sets the
  element's `params` property, such as `{ period: 'month' }`, before the
  element shows and each time the address changes; the element stays the
  same. Give it a property for that: `static properties = { params: {} }`. A
  page with exactly the address goes before a pattern, and the first pattern
  that matches before the next.
- Once a running plugin has a page, the view switcher in the header (and the
  bottom bar on phones) gets a _Plugins_ view, at `/plugins`. It lists every
  plugin page by its `title`, with the plugin's name and icon, except pages
  that need a param, such as `/track/:id`. A page opens
  as a pushed page on that view, with a back button to `/plugins`; the
  header bar shows its title. Preferences › Plugins, where plugins are set
  up, stays as it is.
- `load: () => import('./page.js')` loads the element's module only when the
  page is first opened.
- A custom element cannot be defined twice. After an update the app still has
  the old version's element until it reloads; check with
  `customElements.get` as above, or give the element a name per version.

### Home panels: `host.homePanels`

```js
host.homePanels.define('plays', (container, signal) => {
  host.lit.render(host.lit.html`<p>…</p>`, container);
});
```

The panel shows under its `title`, at the bottom of the home page. The app calls the
function once per time the home page shows; `signal` aborts when the panel
goes. A panel that leaves its container empty takes no room.

Since API 4.11, the heading can have a link to more at its end, and the panel
can hide, such as from a setting:

```js
host.homePanels.define('plays', render, {
  link: { path: '/plugins/starter', title: 'All plays' },
});
host.homePanels.setHidden('plays', true); // and false
```

Plugins load after the home page shows. The app keeps the room the panel took
last time free until its function is done, so the page does not jump: wait
for what you need there, or draw a placeholder as high as the real thing.

`container` is in the home page's shadow root, which has `host.styles`
`buttons`, `boxedList` and `smallMuted`: use their classes, as in a dialog,
without adopting anything. It already lines up with the heading and the
home page's own cards, so draw a `boxed-list` straight into it.

### Now playing buttons: `host.nowPlayingActions`

```js
host.nowPlayingActions.define('remember', {
  run(track) {
    host.notify(`Remembered ${track.title}`);
  },
});
host.nowPlayingActions.setHidden('remember', true); // and false
```

The button sits next to love and shuffle, with the `icon` from the manifest,
drawn in the text colour like the app's own icons: use a single-colour SVG.

### Now playing overlays: `host.nowPlayingOverlays`

Since API 4.12. Something over the art on Now playing, such as lyrics:

```json
"contributes": {
  "nowPlayingOverlays": [{ "id": "lyrics", "title": "Lyrics" }]
}
```

```js
host.nowPlayingOverlays.define('lyrics', (container, signal) => {
  host.lit.render(host.lit.html`<p>…</p>`, container);
});
host.nowPlayingOverlays.setHidden('lyrics', true); // and false
```

- The app draws the button, with the `title` and `icon` from the manifest. On
  Now playing it shows and hides the overlay. On the player bar, on wide
  screens, it opens Now playing with the overlay.
- On screens narrower than 768px the button is an item in a ⋯ menu, with its
  `title` and `icon`, on Now playing and on the player bar. The buttons of
  `nowPlayingActions` are in that menu too.
- `render` is called each time the overlay opens. `signal` aborts when it
  closes, when the user leaves Now playing and when the plugin stops. Do work
  such as a lookup only then, not while nobody sees it.
- One overlay is open at a time. The app remembers which on the device, so it
  is still open for the next track and the next visit. Escape closes it.
- Since API 5.6 a small one, such as a volume slider, can open over another
  overlay instead of in place of it:
  `define('volume', render, { onTop: true })`. It is always as small as a
  message, one of them is open at a time, and Escape closes it first.
  Its button on the player bar, or its item in the ⋯ menu there, opens it
  in a popover on the spot instead of on Now playing. `render` is called for
  that one too, with a `container` and a `signal` of its own.
- `container` covers the art, not the controls, and scrolls when its content is
  higher. Swipes and clicks on it do not change the track or open the large art.
- Since API 4.13 the app draws the panel around it: the margin, the rounded
  corners and frosted glass that text reads on over any cover. Draw no
  background of your own.
- Only a message, such as _No lyrics for this track_? Put the attribute
  `data-message` on the element you draw in `container`: the panel is then as
  small as the message, and the art stays in sight. `data-message="loading"`
  waits a moment before it shows, for an answer that is mostly there at once.
  Meanwhile the panel keeps the shape it had, so it does not flicker between
  two tracks.
- To scroll in it, use `scrollTo()` on your own element. `scrollIntoView()`
  also moves the page around it.
- Its shadow root has `host.styles` `buttons`, `boxedList` and `smallMuted`.

### Visualizers: `host.nowPlayingVisualizers`

Since API 4.15. What moves with the music behind the art on Now playing:

```json
"contributes": {
  "nowPlayingVisualizers": [{ "id": "pulse", "title": "Pulse" }]
}
```

```js
host.nowPlayingVisualizers.define('pulse', (container, visualizer) => {
  const { html, render } = host.lit;
  render(
    html`<style>
        .pulse {
          width: calc(100cqw * var(--level, 0));
          height: 2px;
          background: var(--primary);
        }
      </style>
      <div class="pulse"></div>`,
    container,
  );
  const { style } = container.querySelector('.pulse');
  const analyser = visualizer.analyser();
  visualizer.animate({
    draw() {
      const loudest = Math.max(...analyser.samples().map(Math.abs));
      style.setProperty('--level', loudest);
      return loudest > 0; // still moving?
    },
  });
});
```

The app shows one visualizer at a time, when _Visualisation_ is on in
Preferences › Appearance and the window is at least 768px wide. As soon as
there is more than one, of one plugin or of several, _Visualizer_ in
Preferences chooses between them by their `title`. A plugin can contribute
several, as variants of its look.

- `render` is called each time the visualizer shows, and again when the audio
  comes from another source, as for a track at another sample rate. It may be
  async: `import()` what draws in there, so that it only loads when it is the
  chosen one, and stop when `visualizer.signal` aborted meanwhile.
- `visualizer.signal` aborts when another one is chosen, when the user leaves
  Now playing, and when the plugin stops. Analysers and frames stop by
  themselves; the rest is up to you.
- `visualizer.analyser(options)` reads the music. `fftSize` (2048) is a power of
  two from 32 to 32768, `smoothing` (0.8) goes from 0 to 1, and `channel` is
  `'mix'` (the default), `'left'` or `'right'`.
  - `frequencies()` gives `fftSize / 2` levels in dB, from 0 Hz to half of
    `visualizer.sampleRate`.
  - `samples()` gives the last `fftSize` samples, from -1 to 1.

  Both fill the same array each time, so copy what you want to keep. Before
  anything played they are silent: `-Infinity` and `0`. They get the music as it
  is in the file, before ReplayGain, the equalizer and the balance.

- `visualizer.animate({ style, draw })` runs your frames, at most 60 a second.
  `draw(now)` draws one, and returns whether something still moves. While the
  music is paused the app stops asking for frames once it returns `false`, so
  that a drawing at rest costs nothing. Do not run a
  `requestAnimationFrame` loop of your own.
- `style()` is optional. It is called before the first frame, and before the next
  one whenever the size or the app's colours changed. Read there what a canvas
  needs, with `getComputedStyle`: its size in pixels and its colours. What is
  drawn with elements and CSS needs none of this.
- `container` covers all of the page behind the art and the controls. It is a
  size container: `100cqw` and `100cqh` are its width and height. It is hidden
  from screen readers, and clicks go through it.
- Fill all of it: the controls are on frosted glass, and what you draw shines
  through. Only keep what has to be read, such as a scale, clear of what lies over
  it: `--visualizer-art` is the width of the art in the middle (`0px` with smaller
  album art), and `--visualizer-bottom` the height of what is at the bottom.
- Its shadow root has no `host.styles`. For styles that only your visualizer
  gets, use `container.attachShadow()`.

### Skins: `host.skins`

Since API 5.6 a plugin can give the whole app another look:

```js
export function activate(host) {
  host.skins.define('dusk', { title: 'Dusk', stylesheet: 'skin.css' });
}
```

Once a plugin has added a skin, Preferences › Appearance has a choice between
the skins and _Default_, the app's own look. Each person chooses on their own
device, and a new skin changes nothing until it is chosen. One plugin can have
several. A skin is not listed in `plugin.json`, so it works with any
node-mp3stream that has plugins. A skin with frosted glass says so with
`modern: true`: Preferences then lists it under _Modern_, with
the app's own look, and the others under _Classic_. Do call it a skin in the `description`:
Preferences › Plugins groups the plugins by type, and goes by that word for a
plugin that is turned off.

`skin.css` is a file in the plugin that gives the app's
[custom properties](#styling) other values, over its own:

```css
:root {
  --background: light-dark(#fdf6e3, #002b36);
  --radius-large: 4px;
  --font: 'Atkinson Hyperlegible', system-ui, sans-serif;
}
```

- **Only custom properties** on `:root` reach the app: its components are
  shadow roots, where other rules do nothing.
- **Light and dark**: give both, with `light-dark()`.
- **The accent colour**: `--dynamic-accent` is the album art's colour, as it
  is, and is not set when there is none or it is turned off in Preferences.
  `--dynamic-primary` is that colour, made light or dark enough for text. So
  `--primary: var(--dynamic-primary, #005fb8)` follows the art, with blue
  without it.
- **The system's accent colour**: `--system-accent`, and `--system-primary`,
  which is readable as text. For a skin after a system:
  `var(--dynamic-primary, var(--system-primary, #005fb8))`. They are only set
  where the browser gives the real colour: Firefox (on Windows always a blue),
  and Chrome or Edge on a computer with JSMusicDB installed as an app.
- **Glass, greys and art**: a skin says yes (`1`) or no (`0`) to five things.
  They are part of its look, not a preference:

  | Custom property        | With `1`                                                                                                                                                                                                                | The app's own        |
  | ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
  | `--frosted-glass`      | The player, Now playing and what floats show what is behind them, blurred. With `0` they are solid, and a shade of black lies behind a dialog. The player also floats with `1`, and is a bar along the bottom with `0`. | `1`                  |
  | `--backdrop-greyscale` | The page behind a dialog is in greys                                                                                                                                                                                    | `0`                  |
  | `--album-header-art`   | The header of an album has its art as background                                                                                                                                                                        | `1`                  |
  | `--sticky-headings`    | Headings stay in sight while their list scrolls (5.6); the user can choose otherwise                                                                                                                                    | `1`                  |
  | `--heading-glass`      | Those that stay in sight are frosted glass, and solid with `0` (5.6)                                                                                                                                                    | as `--frosted-glass` |

  A skin must look right with `--sticky-headings` both ways, whatever it says
  itself: the user can choose in Preferences.

- **Controls**: a skin can also shape buttons, switches, tabs, menus, toasts,
  tooltips, the chosen row, menus under the pointer, fields, scrollbars, and the
  sizes of rows and switches: see the [properties](#styling) marked 5.6.
- **Forms and jump lists** (5.6): how forms are laid out, their controls, and the
  letters to jump to can differ per system, and between wide and narrow windows:
  those with `-narrow` are for the latter. For forms narrow is below 720px, for
  jump lists below 576px.
- **Track rows**: what they show, in which order and how wide, or with columns:
  see [Track rows](#track-rows) (5.8.1).
- **Contrast**: a skin must meet WCAG 2.2 AA, in light and dark and with any
  accent. Text, also when dimmed by `--dim-opacity`, and the accent need 4.5:1
  on every surface, and `--focus-ring` needs 3:1. So do the header bar, the
  chosen tab, toasts and tooltips on their own background (4.5:1), the
  chosen row, a menu's item under the pointer and a field (4.5:1), and a
  switch of your own (3:1). `pnpm check-skin skin.css` in
  the [plugins repository](https://github.com/lucienimmink/jsmusicdb-plugins#checking-a-skin)
  measures it; every skin there has to pass. The app does not check a skin
  itself.
- **Fonts and images** by a relative address don't load. Name fonts people
  may have, and end with `system-ui, sans-serif`.

#### Track rows

Since 5.8.1 a skin can lay out the rows of every list of tracks. This one has
columns, with the time after the title and without file types:

```css
:root {
  --track-details: columns;
  --track-details-size: 1rem;
  --track-type: none;
  --track-height: 2.5rem;
  --track-padding-block: 0;
  --track-title-order: 1;
  --track-time-order: 2;
  --track-artist-order: 3;
  --track-album-order: 4;
  --track-menu-order: 5;
}
```

| Property                                                                                                                                                       | What it sets                                                                                                                                                                                                                  |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--track-details`                                                                                                                                              | The artist and album `below` the title, with the file type below the time; or `columns`, each in its own                                                                                                                      |
| `--track-details-size`                                                                                                                                         | The size of their text                                                                                                                                                                                                        |
| `--track-number`, `--track-artist`, `--track-album`, `--track-type`, `--track-time`                                                                            | Whether the row has it: `show` or `none`                                                                                                                                                                                      |
| `--track-number-order`, `--track-title-order`, `--track-artist-order`, `--track-album-order`, `--track-type-order`, `--track-time-order`, `--track-menu-order` | The place in the row, the lowest first. All are `0`, which keeps the app's order: as in this list                                                                                                                             |
| `--track-number-width`, `--track-type-width`, `--track-time-width`                                                                                             | How wide these are. The number has twice the width where it includes the disc                                                                                                                                                 |
| `--track-title-flex`, `--track-artist-flex`, `--track-album-flex`                                                                                              | The `flex` of a column: `3 1 0` for a share of the room, `0 0 12rem` for a fixed width                                                                                                                                        |
| `--track-height`, `--track-gap`, `--track-padding-block`, `--track-padding-inline`                                                                             | The least height of a row, the room between its parts, above and below them, and at its start and end (`0.875rem 0.375rem`). The menu button is 2.25rem high. The app has less room on phones; what a skin sets goes for both |
| `--track-columns-height`, `--track-columns-padding-block`, `--track-columns-details-size`                                                                      | The same three where the row has columns: one line, which can be lower than a row on a phone (5.8.1)                                                                                                                          |
| `--track-columns-wrap`                                                                                                                                         | Long texts in columns: `normal`, on more lines, or `nowrap`, cut off so that every row is as high (5.8.1)                                                                                                                     |
| `--track-line`                                                                                                                                                 | The colour of the line below a row, or `transparent` (5.8.1)                                                                                                                                                                  |
| `--track-stripe-bg`                                                                                                                                            | A colour over every other row: a faint, see-through one (5.8.1)                                                                                                                                                               |
| `--track-active-bg`, `--track-radius`                                                                                                                          | The background of the playing row, and the corners of every row (5.8.1)                                                                                                                                                       |

- A row narrower than 40rem, as on phones and in the column browser, has no
  columns: the artist and album are below the title there, and their order, the
  `flex` ones and `--track-type-width` do nothing.
- A list shows what it has: the number only for the tracks of one album, the
  album and the file type only where the tracks are from more.
- The title and the menu are always there. The playing row has its icon before
  the title when there is no number.
- The order is only how it looks: with the keyboard and a screen reader the
  title comes first and the menu last.

Since API 5.6 a skin can use another one in place of a stylesheet, to follow
something such as the system:

```js
host.skins.define('system', {
  title: 'System',
  uses: { key: 'aqua/aqua', name: 'Aqua' }, // {plugin}/{skin}, or null
});
```

Define it again to switch. `null` is the app's own look. When the plugin of
that skin is not installed or turned off, the app has its own look and says in
a toast that the skin is missing. It must be a skin with a stylesheet.

The app keeps the chosen skin on the device, so it starts with it. When the
plugin is turned off or removed, the app has its own look again.

### Playlist sources: `host.playlistSources`

Since API 4.16. An entry in the sidebar of the playlists page, after the app's
own playlists, for a way to make a playlist:

```json
"contributes": {
  "playlistSources": [{ "id": "mine", "title": "My playlist" }]
}
```

```js
host.playlistSources.define('mine', async (container, source) => {
  const { html, render } = host.lit;
  const ids = await myTrackIds();
  render(
    html`<div class="boxed-list">
      <div class="row">
        <span class="row-text">
          <span class="row-title">${ids.length} tracks</span>
        </span>
      </div>
    </div>`,
    container,
  );
  await source.show({ name: 'My playlist', tracks: ids });
});
```

The app draws the entry and, on the page, the `title` as a heading. Under the
heading is the `container`, for what the source needs, such as a form. Under
that is the playlist it shows: the same list as the app's own playlists, where
a click on a track plays the playlist from there. On a phone, the entry is in
the playlist menu.

- `render` is called each time the user chooses the entry. It may be async.
- `source.signal` aborts when the user chooses another playlist, leaves the
  page, or when the plugin stops.
- `source.show({ name, tracks })` shows these track ids, in order, as the
  playlist under the container, in place of the one shown before. Unknown ids
  are left out. It resolves with how many are in the collection; with none, no
  playlist shows. Find ids with `host.library`.
- The container has the app's buttons, forms and boxed lists, with room
  between its blocks: draw with their classes, as on a page.
- The entry's address is `/playlists/{plugin}.{id}`, such as
  `/playlists/paste-playlist.paste`.
- `setHidden(id, true)` hides the entry, such as when an account it needs is
  not linked.

### Artist and album page buttons: `host.artistActions`, `host.albumActions`

Since API 4.7. An icon button on the artist page, under its title, or on
the album page, next to _Queue album_. In Browse, the same buttons sit next
to the artist's name above the albums and next to the album's name above
the tracks:

```json
"contributes": {
  "artistActions": [{ "id": "bio", "title": "Biography", "icon": "info.svg" }],
  "albumActions": [{ "id": "about", "title": "About this album" }]
}
```

```js
host.artistActions.define('bio', {
  async available(artist, signal) {
    // only show the button when there is something to show
    return Boolean(await findBiography(artist, signal));
  },
  run(artist) {
    // open a dialog, for instance
  },
});
host.albumActions.define('about', { run(album) {} });
host.artistActions.setHidden('bio', true); // on every artist page
```

- `run` gets the shown artist (`{ name, albums, mbid?, path }`) or album
  (`{ name, artist, year?, tracks, mbid?, path }`). An album's `artist` is
  its album artist; its `mbid` is the MusicBrainz **release** id from the
  tags, when there is one.
- `available` is optional. The app asks it each time a page or Browse
  shows another artist or album, and only shows the button once it answers
  `true`; the button then fades in. `signal` aborts when the page moves
  on, so a slow answer never shows a button for the wrong artist.
- The icon is drawn in the text colour, as for Now playing buttons.

### Dialogs: `host.dialog`

Since API 4.7. The app's own dialog, so it looks and closes like
Preferences: a header bar with the title and a close button, Escape or a
click outside to close, and the whole screen on a phone.

```js
const dialog = host.dialog.open({
  title: 'Radiohead',
  lang: 'en', // the content's language, for screen readers
  styles: [sheet], // CSSStyleSheets of your own, besides the app's
  render(container, signal) {
    host.lit.render(host.lit.html`<p>…</p>`, container);
  },
});
dialog.close();
dialog.signal; // aborts when it closes, however it closes
```

`container` is in the dialog's shadow root, which has `host.styles`
`buttons`, `boxedList` and `smallMuted`. Text in it is kept to a readable
width. The dialog closes when the app goes to another page or the plugin
stops, and opening a second one closes the first.

### Album art: `<album-art>`

Since API 4.7. The app's own element, which plugins use as it is: it finds
the art the way the app does, shares what the app already found, loads it
when it scrolls into view and shows a placeholder when there is none. Its
name and these attributes are part of the plugin API.

```js
html`<album-art
  artist=${track.albumArtist || track.artist}
  album=${track.album}
  mbid=${track.mbid ?? ''}
  dimension="70"
  static
></album-art>`;
```

- `artist` and `album`: the album's artist and name. Leave `album` out for
  an artist's picture.
- `mbid`: the album's MusicBrainz id, when known; it finds the art sooner.
- `dimension`: the size, in pixels, to ask for. `static` keeps it at that
  size; without it, the element follows its width on the page.
- Give it a size with CSS. At the start of a `.row`, `host.styles.layout`
  makes it 48 pixels and rounded, as in the home page's _Recently played_.

### Spinner: `<loading-indicator>`

Since API 4.11. The app's own spinner, with a `label` for screen readers. In
a `.status-page`, put it in the `.status-icon`.

```js
html`<loading-indicator label="Loading your plays"></loading-indicator>`;
```

### Outside sources: `host.lastfm`, `host.listenbrainz`, `host.musicbrainz`

Since API 4.7.

```js
if (host.lastfm.available) {
  const { artist } = await host.lastfm.get('artist.getInfo', {
    artist: 'Radiohead',
    autocorrect: '1',
  });
}
const artist = await host.musicbrainz.get(`/artist/${mbid}`, {
  inc: 'url-rels',
});
```

- `host.lastfm.get(method, params)` reads Last.fm with the app's API key,
  which the plugin never sees. Only methods that read (`….get…` and
  `….search`). `available` is false in a build without a key; `get` then
  throws, as it does when Last.fm answers an error. The app and plugins
  share answers until the app reloads: asking for what the album art already
  asked costs no call. For numbers that change, such as your top artists, ask
  for a new answer with `host.lastfm.get(method, params, { fresh: true })`.
  Since API 4.11.
- `host.listenbrainz.get(path, params)` reads the public statistics of a user,
  such as `/stats/user/{name}/artists` with `{ range: 'month' }`, and nothing
  else. It never sends the user's token. `undefined` means ListenBrainz has not
  worked them out yet. Put a name in the path with `encodeURIComponent`. Since
  API 4.11.
- Calls to Last.fm and ListenBrainz are spread out: at most three at a time,
  for every plugin together.
- `host.musicbrainz.get(path, params)` reads `https://musicbrainz.org/ws/2`
  as JSON. The app and every plugin share one queue, at most one call a
  second as MusicBrainz asks, retried when it is busy. Expect to wait.

### Settings: `host.settings`

Declare settings in the manifest; Preferences › Plugins shows them, so a
plugin needs no settings UI. Types: `boolean`, `number` (`min`, `max`,
`step`), `choice` (`options`) and `text` (`maxLength`). Settings are kept per
device.

```js
host.settings.get('greeting'); // the value, or the default
host.settings.all();
await host.settings.set('greeting', 'Hi');
host.settings.on('change', ({ key, value }) => …);
```

`host.settings.setHidden(key, true)` hides a setting's row, such as a
switch for an account that is not linked; it keeps its value.

### Settings pages: `host.settingsPages`

For settings that do not fit the declared rows, such as a list to manage.
Each page is a row in the plugin's Settings, on its page in Preferences ›
Plugins, with its title and a subtitle of the plugin's choosing, and opens
there in place, with a back button to the plugin's page.

```json
"contributes": {
  "settingsPages": [{ "id": "saved", "title": "Saved scrobbles" }]
}
```

```js
host.settingsPages.define('saved', {
  element: 'my-plugin-saved', // starts with the plugin's id
  load: () => import('./saved.js'), // optional, on first open
});
host.settingsPages.setSubtitle('saved', '12 waiting');
```

### Scrobbling: `host.accounts`, `host.scrobbling`

- `host.accounts.lastfm`, `host.accounts.listenbrainz`: whether those
  accounts are linked. Never their keys. Up to date before `account-change`
  reaches the plugin.
- `host.accounts.user('lastfm')`, or `'listenbrainz'`: resolves with the user
  name of that account, or `undefined` when it is not linked. Needs
  `accounts:read` in `permissions`; without it, it rejects. Since API 4.11.
- `host.scrobbling.holdBack({ services, hold })` keeps the app's scrobbles
  back from Last.fm, ListenBrainz or both, until the plugin stops. As the
  app scrobbles, it calls `services(scrobble)`, which must answer at once
  with the services to hold back; it sends the rest, and calls
  `hold(scrobble, services)`. When `hold` throws, the app sends the
  scrobble after all. A scrobble is `{ track, scrobbledAt }`, in seconds.
  One plugin at a time.
- `host.lastfm.scrobble([{ artist, track, album?, timestamp, duration? }])`
  signs and sends up to 50 scrobbles and resolves with
  `{ accepted, ignored }`. Last.fm ignores scrobbles over 14 days old.
- `host.listenbrainz.submit([{ artist, track, album?, listenedAt,
durationMs? }])` sends up to 1000 listens as an `import`.
- `host.lastfm.takeLegacyScrobbles()`: the scrobbles JSMusicDB kept until
  4.5.1, handed over once.

The [manual scrobbling](plugins/manual-scrobbling.md) plugin uses all of
these but `accounts.user`.

### Equalizer: `host.equalizer`

The parametric equalizer of Preferences › Playback › Equalizer. Reading it
needs `equalizer:read` in `permissions`, changing it `equalizer:write`;
without them its methods throw. The balance is not part of it. Since API
4.9.

```js
host.equalizer.enabled; // on or off
host.equalizer.presets(); // copies, Flat first
host.equalizer.active(); // the preset that plays when it is on
await host.equalizer.setEnabled(true);
await host.equalizer.activate(id);
const id = await host.equalizer.savePreset({
  name: 'Loudness',
  autoPreamp: true,
  preamp: 0,
  bands: [
    { type: 'low-shelf', frequency: 100, q: 0.7, gain: 6, enabled: true },
  ],
});
await host.equalizer.deletePreset(id);
host.equalizer.parse(text, 'HD 600 ParametricEQ.txt'); // Equalizer APO text
host.equalizer.on('change', ({ enabled, active }) => …);
```

- A band is `{ type, frequency, q, gain, enabled }`. Types: `peak`,
  `low-shelf`, `high-shelf`, `low-pass`, `high-pass`, `band-pass`, `notch`
  and `all-pass`. Shelves take their midpoint frequency and Q, as Equalizer
  APO's `LSC`/`HSC`. Values are brought within 10 Hz–24 kHz, Q 0.1–30,
  ±30 dB gain, a preamp of −30–0 dB and 31 bands.
- `savePreset` with the `id` of one of the plugin's presets replaces it. A
  plugin changes and deletes only the presets it saved; they show its id in
  Preferences, and stay when the plugin is removed. A name that is taken
  gets a number.
- `parse` reads Equalizer APO and AutoEQ text as the app's own import does,
  into `{ name, preamp, bands, notes }`, and throws when there are no
  filters.

The [Loudness](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/loudness) plugin uses it.

### Volume: `host.volume`

The volume where the music plays: on this device, or on the TV or speaker it
plays on. Since API 5.6.

```js
host.volume.available; // whether it can be changed there
host.volume.canMute;
host.volume.level; // 0 to 1; undefined while a device has not said
host.volume.muted;
await host.volume.setLevel(0.5);
await host.volume.setMuted(true);
host.volume.on('change', ({ available, canMute, level, muted }) => …);
```

- It is not available on a TV that leaves the volume to its own remote, nor
  on another JSMusicDB. `change` tells when the music goes to another device.
- On this device it starts at 1 and the app does not keep it: keep it in
  `host.storage` and set it in `activate`, but only while
  `host.player.target` is `undefined`. Once the plugin stops, it is 1 again,
  as there is no control left.
- The level is in even steps to the ear. Visualizers do not see it.
- Call `setLevel` as often as a slider moves: a device gets only the last.

The [Volume](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/volume) plugin uses it.

### Storage: `host.storage`

A key-value store in IndexedDB, of the plugin's own, on this device:
`get`, `set`, `delete`, `keys` and `clear`. Values are anything IndexedDB
can store.

### Everything else

- `host.notify(message)`: a short message at the bottom of the window.
- `host.language`: the app's language, such as `en`. Since API 4.7.
- `host.sanitize(html)`: outside HTML cut down to paragraphs, line breaks,
  lists, emphasis and http(s) links, which open in a new tab. Everything
  else goes; the text stays. Since API 4.7.
- `host.navigation.navigate(path)`, `host.navigation.route`. A path is the
  app's own, such as `/albums`, also where the app is in a folder of its server
  (`/app/albums`). A link in your own HTML can use it too, but opens the wrong
  address in a new tab.
- `host.server.fetch(path, init)`: a request to the signed-in node-mp3stream
  server, such as `/proxy?remote=…`. The host adds the sign-in; plugins never
  see a token.
- `host.assetUrl('icon.svg')`: the URL of a file in the plugin.
- `host.plugin`: a copy of the manifest. `host.apiVersion`: the API version, which is the app's version.

## Styling

Plugins follow the app's look with CSS, never with script:

- **Shared stylesheets**, as `CSSStyleSheet`s to adopt in a shadow root:
  `host.styles.buttons` (`.btn`, `.btn-primary`, `.btn-secondary`,
  `.btn-destructive`), `forms`, `boxedList` (`.boxed-list`, `.row`),
  `container`, `headers` (`h2.header`), `smallMuted`, `layout` (`.section`)
  and, since API 4.11, `toggleGroup` (`.toggle-group`), `tag` (`.tag`),
  `statusPage` (`.status-page`) and `pageTitle` (`h2.page-title`). The
  [style guide](STYLEGUIDE.md) shows how the app uses them. With `host.lit.LitElement`, list them in `static styles`.
- **A page** is laid out as the app's own pages are: a heading, then a
  section under it. `.container` alone lays its children out in a row, so
  add `container-block`:

  ```js
  html`<div class="container container-block">
    <h2 class="header">Remembered</h2>
    <div class="section">
      <ul class="boxed-list">
        <li class="row">
          <span class="row-text">
            <span class="row-title">Airbag</span>
            <span class="row-subtitle">Radiohead · OK Computer</span>
          </span>
        </li>
      </ul>
    </div>
  </div>`;
  ```

  `.section` insets its content like the app's cards and spaces its
  children. A home panel is a `.section` already.

- **Lit**: `host.lit` has `html`, `svg`, `css`, `render`, `nothing`,
  `noChange`, `unsafeCSS`, `LitElement`, and the `classMap`, `styleMap`,
  `ifDefined` and `repeat` directives. Use it instead of bundling Lit.
- **Custom properties**: these follow light, dark and the accent colour taken
  from the album art by themselves. They are part of the plugin API: the app
  does not rename them in a minor version.

  | Property                                                                                                                                                                                            | For                                                                                                                                                                                                                                        |
  | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
  | `--primary`, `--primary-hover`                                                                                                                                                                      | The accent colour                                                                                                                                                                                                                          |
  | `--text-color`                                                                                                                                                                                      | Text                                                                                                                                                                                                                                       |
  | `--background`, `--background2`, `--background3`                                                                                                                                                    | The page, cards, raised surfaces                                                                                                                                                                                                           |
  | `--border-colour`                                                                                                                                                                                   | Lines and borders                                                                                                                                                                                                                          |
  | `--error-color`, `--error-bg`                                                                                                                                                                       | Errors                                                                                                                                                                                                                                     |
  | `--dim-opacity`                                                                                                                                                                                     | Dimmed text and icons                                                                                                                                                                                                                      |
  | `--radius-small`, `--radius-medium`, `--radius-large`                                                                                                                                               | Corners                                                                                                                                                                                                                                    |
  | `--radius-button`, `--radius-dialog`                                                                                                                                                                | Corners of buttons and tabs, and of dialogs                                                                                                                                                                                                |
  | `--font`                                                                                                                                                                                            | The font                                                                                                                                                                                                                                   |
  | `--headerbar-bg`, `--headerbar-shade`                                                                                                                                                               | The bars at the top and bottom, and their line                                                                                                                                                                                             |
  | `--sidebar-bg`, `--secondary-sidebar-bg`                                                                                                                                                            | Sidebars                                                                                                                                                                                                                                   |
  | `--panel-info-filter`                                                                                                                                                                               | The glass of the player and panels                                                                                                                                                                                                         |
  | `--card-shadow`, `--dialog-shadow`                                                                                                                                                                  | Elevation                                                                                                                                                                                                                                  |
  | `--colour-transition`                                                                                                                                                                               | Following the accent colour smoothly                                                                                                                                                                                                       |
  | `--motion`                                                                                                                                                                                          | How long anything that moves or fades takes: 0.2s, or what the skin has for it                                                                                                                                                             |
  | `--primary-subtle`                                                                                                                                                                                  | The accent colour, faint, as a background                                                                                                                                                                                                  |
  | `--button-bg`, `--button-hover-bg`, `--button-active-bg`                                                                                                                                            | Buttons                                                                                                                                                                                                                                    |
  | `--disabled-opacity`, `--button-disabled-opacity`, `--button-disabled-bg`, `--button-disabled-color`, `--button-disabled-border`                                                                    | What can't be used now: how much it fades, and buttons that have colours of their own for it, with their opacity at 1 (5.8.1)                                                                                                              |
  | `--hover-bg`, `--active-bg`                                                                                                                                                                         | Rows and links under the pointer, and pressed                                                                                                                                                                                              |
  | `--radius-popover`, `--radius-toast`, `--radius-control`                                                                                                                                            | Corners of menus, of toasts, and of what is round: switches, sliders, progress bars and tags (5.6)                                                                                                                                         |
  | `--title-weight`, `--strong-weight`                                                                                                                                                                 | How bold titles are, and headings, buttons and tabs (5.6)                                                                                                                                                                                  |
  | `--button-border`                                                                                                                                                                                   | The line around buttons and fields (5.6)                                                                                                                                                                                                   |
  | `--switch-track`, `--switch-border`, `--switch-thumb`, `--switch-thumb-on`                                                                                                                          | A switch that is off, and its round part while off and on (5.6)                                                                                                                                                                            |
  | `--tab-selected-bg`, `--tab-selected-color`                                                                                                                                                         | The chosen tab (5.6)                                                                                                                                                                                                                       |
  | `--headerbar-color`, `--headerbar-height`                                                                                                                                                           | Text in the header bar, and its height (5.6)                                                                                                                                                                                               |
  | `--toast-bg`, `--toast-color`, `--tooltip-bg`, `--tooltip-color`                                                                                                                                    | Toasts and tooltips (5.6)                                                                                                                                                                                                                  |
  | `--undershoot-line`                                                                                                                                                                                 | The line where a list has more to scroll to, an image: dashes, as in GTK 3. `none` for no line (5.6)                                                                                                                                       |
  | `--scrollbar-thumb`, `--scrollbar-track`                                                                                                                                                            | Scrollbars (5.6)                                                                                                                                                                                                                           |
  | `--selected-bg`, `--selected-hover-bg`, `--selected-color`, `--selected-dim-opacity`, `--selected-weight`                                                                                           | The chosen row of a list (5.6)                                                                                                                                                                                                             |
  | `--selected-focus-bg`, `--selected-focus-hover-bg`, `--selected-focus-color`, `--selected-focus-dim-opacity`                                                                                        | The chosen row while its list has the focus (5.6)                                                                                                                                                                                          |
  | `--selected-line`, `--tab-selected-line`                                                                                                                                                            | The colour of a short line at the start of the chosen row, and under the chosen tab (5.6)                                                                                                                                                  |
  | `--menu-hover-bg`, `--menu-active-bg`, `--menu-hover-color`                                                                                                                                         | The item of a menu under the pointer (5.6)                                                                                                                                                                                                 |
  | `--toggle-selected-bg`, `--toggle-selected-color`                                                                                                                                                   | The chosen one of linked buttons (5.6)                                                                                                                                                                                                     |
  | `--field-bg`, `--field-shadow`                                                                                                                                                                      | Text fields (5.6)                                                                                                                                                                                                                          |
  | `--field-radius`, `--field-padding`, `--field-focus`                                                                                                                                                | The corners and room of a text field, and how it shows the focus: a `ring`, or a `line` at its bottom (5.6)                                                                                                                                |
  | `--search-radius`, `--search-icon`                                                                                                                                                                  | The corners of a search field, and its icon at the `start` or the `end` (5.6)                                                                                                                                                              |
  | `--form`, `--form-narrow`                                                                                                                                                                           | The rows of a form: a `card`; `plain`, straight on the page; `split`, a card each; or `columns`, with the labels in the first column, on a wide window only (5.6)                                                                          |
  | `--form-gap`, `--form-row-radius`, `--form-end-radius`                                                                                                                                              | With `split`: the room between the rows, their corners, and those of the first and the last (5.6)                                                                                                                                          |
  | `--entry`, `--entry-narrow`                                                                                                                                                                         | The label of a text field in a form: `inside` it, `beside` it or `above` it (5.6)                                                                                                                                                          |
  | `--toggle`, `--toggle-narrow`                                                                                                                                                                       | Yes or no in a form: a `switch`, or a `check` box before its label (5.6)                                                                                                                                                                   |
  | `--number-buttons`                                                                                                                                                                                  | The buttons of a number: `native`, those of the browser; `beside` each other, `stacked`, or `none` (5.6)                                                                                                                                   |
  | `--check-size`, `--check-radius`, `--check-border`, `--check-border-width`, `--check-bg`                                                                                                            | A check box (5.6)                                                                                                                                                                                                                          |
  | `--select-bg`, `--select-shadow`, `--select-min-width`, `--icon-select`                                                                                                                             | The button of a choice, with a line as an inset shadow, and its arrow, an image as the icons are (5.6)                                                                                                                                     |
  | `--select-menu`                                                                                                                                                                                     | The list of a choice: `native`, or a `menu` in the look of the skin. On touch screens, and in browsers that cannot do it, it stays that of the device (5.6)                                                                                |
  | `--select-check`, `--select-checked-bg`, `--select-checked-line`                                                                                                                                    | The chosen one in that menu: a check mark at the `end`, the `start` or `none`; a background; and the colour of a line at its start (5.6)                                                                                                   |
  | `--jump`, `--jump-narrow`                                                                                                                                                                           | The letters or years to jump to in a long list. On a wide window: a `dialog`, a `popover` at the heading, or `full`, over the window. On a narrow one: a `sheet` at the bottom, those last two, or a `strip` along its end (5.6)           |
  | `--jump-cell`, `--jump-text`, `--jump-radius`, `--jump-bg`, `--jump-current-bg`, `--jump-current-color`                                                                                             | The size, text, corners and background of such a letter, and the colours of the one you are at (5.6)                                                                                                                                       |
  | `--control-weight`                                                                                                                                                                                  | How bold buttons and tabs are (5.6)                                                                                                                                                                                                        |
  | `--title-align`, `--dialog-header-columns`                                                                                                                                                          | Where titles of dialogs and columns stand: `center`, or `start` with `auto 1fr auto` (5.6)                                                                                                                                                 |
  | `--window-title-align`, `--window-title-size`, `--window-title-weight`                                                                                                                              | The page's title in the header bar, on phones and with the views at the side: `center`, `start`, or `start-wide` for at the start on wide windows only (5.6)                                                                               |
  | `--window-subtitle`                                                                                                                                                                                 | The artist of an album there: `below` the title, `beside` it, or `none` (5.6)                                                                                                                                                              |
  | `--row-height`, `--list-row-height`                                                                                                                                                                 | How high the rows of a card are, and of a list to choose from (5.6)                                                                                                                                                                        |
  | `--radius-icon-button`                                                                                                                                                                              | Corners of round buttons with an icon, in rows and dialogs (5.6)                                                                                                                                                                           |
  | `--switch-width`, `--switch-height`, `--switch-thumb-size`, `--switch-thumb-off-scale`                                                                                                              | The size of a switch, and how much smaller its round part is while off (5.6)                                                                                                                                                               |
  | `--navigation`                                                                                                                                                                                      | Where the views are on a wide window: `top`, tabs in the header bar; `sidebar`, a list along the side; `rail`, icons with small labels there (5.6)                                                                                         |
  | `--menu-side`                                                                                                                                                                                       | Where the main menu is in the header bar: `end`, `start` or `before-search`; on phones `start` is the end too (5.6)                                                                                                                        |
  | `--back-side`                                                                                                                                                                                       | Where the back button is: `start`, `before-menu` (with the menu at the `start`) or `page`, beside the views at the side (5.6)                                                                                                              |
  | `--dialog-tab-radius`, `--dialog-tab-selected-bg`, `--dialog-tab-selected-color`, `--dialog-tab-line`, `--dialog-tab-line-size`, `--dialog-tab-line-position`                                       | The tabs in Preferences, with a line at the `top` or `bottom` of the chosen one (5.6)                                                                                                                                                      |
  | `--motion-colour`, `--motion-fast`, `--motion-dialog`                                                                                                                                               | How long colours, controls such as a switch, and dialogs take, apart from `--motion` (5.6)                                                                                                                                                 |
  | `--state-easing`, `--fade-easing`, `--open-easing`, `--edge-easing`, `--slide-easing`                                                                                                               | The easing of controls, of fades, of what opens in place, of what comes in from an edge, and of a change of track (5.6)                                                                                                                    |
  | `--dialog-scale`                                                                                                                                                                                    | The size a dialog opens from: 0.95 (5.6)                                                                                                                                                                                                   |
  | `--dialog-max-width`, `--dialog-max-height`, `--dialog-margin`                                                                                                                                      | How wide and high a dialog can be, and what it keeps free of the window at its sides. Preferences keeps its own width (5.6)                                                                                                                |
  | `--dialog-narrow`, `--alert-narrow`                                                                                                                                                                 | What a dialog, and an alert, is on phones: a `sheet` at the bottom or a `window` in the centre; a dialog can also be `full`, the whole screen (5.6)                                                                                        |
  | `--alert-min-width`, `--alert-max-width`, `--alert-align`, `--alert-button`                                                                                                                         | An alert is as wide as its text, between these two; its text is at the `center` or the `start`; the `flex` of its buttons: `1 1 40%` fills the width, `0 0 auto` puts them at the end (5.6)                                                |
  | `--preferences`                                                                                                                                                                                     | Preferences on a wide window: `tabs` in its header bar; `tabs-start`, below the title; `tabs-stacked`, there in the centre, with icons above the labels; a `sidebar`; a `drawer` at the end of the window; or a `page` that fills it (5.6) |
  | `--preferences-narrow`, `--preferences-arrows`                                                                                                                                                      | Preferences on a narrow window: `tabs` at the bottom, or a `list` of its pages to start with, with arrows (`1`) or without (`0`) (5.6)                                                                                                     |
  | `--alert-action`                                                                                                                                                                                    | The button of an alert that does it: `last`, after Cancel, or `first` (5.6)                                                                                                                                                                |
  | `--dialog-close`                                                                                                                                                                                    | The close button of a dialog: at its `end`, at its `start`, or `start-full`: at the start on phones only. With a back button it is always at the end (5.6)                                                                                 |
  | `--toast-side`, `--toast-align`, `--toast-margin`, `--toast-min-width`, `--toast-corners`                                                                                                           | A toast: at the `bottom` or the `top`; `center`, `flex-start` or `flex-end`; how far from the bars there, how wide at least, and its corners (5.6)                                                                                         |
  | `--slider-track`, `--slider-track-color`, `--slider-fill`                                                                                                                                           | The track of a slider: how thick, its colour, and that of the filled part (5.6)                                                                                                                                                            |
  | `--slider-thumb-width`, `--slider-thumb-height`, `--slider-thumb-radius`, `--slider-thumb-shadow`                                                                                                   | The handle of a slider. Give it a line with an inset shadow (5.6)                                                                                                                                                                          |
  | `--slider-thumb`, `--slider-thumb-hover`, `--slider-thumb-active`                                                                                                                                   | The background of the handle, a colour or an image; under the pointer, and while it is held (5.6)                                                                                                                                          |
  | `--slider-gap`, `--slider-inset`                                                                                                                                                                    | A gap between the handle and the track, and how far the handle stays from the ends (5.6)                                                                                                                                                   |
  | `--seek`                                                                                                                                                                                            | The seek bar on Now playing: a `line`, or a `slider` with the handle (5.6)                                                                                                                                                                 |
  | `--seek-track`, `--seek-thumb-width`, `--seek-thumb-height`                                                                                                                                         | With that `slider`: how thick its track is, and the size of its handle, if not those of other sliders (5.7.1)                                                                                                                              |
  | `--player-button-radius`                                                                                                                                                                            | Corners of the buttons in the player and on Now playing (5.7.1)                                                                                                                                                                            |
  | `--play-button-bg`, `--play-button-hover-bg`, `--play-button-active-bg`, `--play-button-color`, `--play-button-radius`, `--play-button-shadow`                                                      | The play button there: its background, also under the pointer and pressed, its icon and its corners. Give it a line with an inset shadow (5.7.1)                                                                                           |
  | `--ripple`                                                                                                                                                                                          | With `1` a circle spreads from where you press (5.6)                                                                                                                                                                                       |
  | `--spinner-color`, `--spinner-turn`, `--spinner-arc`, `--spinner-dash`, `--spinner-still-dash`, `--spinner-radius`, `--spinner-width`, `--spinner-cap`, `--spinner-track-opacity`, `--spinner-fade` | The spinner: its turn, its arc over a track, and whether it fades out around the ring (5.6)                                                                                                                                                |
  | `--spinner-spokes`, `--spinner-spokes-dash`, `--spinner-spokes-radius`, `--spinner-spokes-width`                                                                                                    | Spokes in the spinner: `1` shows them (5.6)                                                                                                                                                                                                |
  | `--loading-bg`, `--loading-icon`, `--loading-icon-size`, `--loading-gap`                                                                                                                            | The screen while the app starts: its background, and the app's icon there, `block` or `none`, with its size and the room below it (5.8)                                                                                                    |
  | `--loading-delay`, `--loading-spinner-size`, `--loading-title`                                                                                                                                      | The spinner on that screen: after how long it shows, its size, and whether it has a title, `block` or `none`. The spinner itself is that of `--spinner-*` (5.8)                                                                            |
  | `--loading-title-size`, `--loading-title-weight`                                                                                                                                                    | How large and how bold that title is (5.8.1)                                                                                                                                                                                               |
  | `--progress-height`                                                                                                                                                                                 | How high a progress bar is (5.6)                                                                                                                                                                                                           |
  | `--progress-track`, `--progress-radius`, `--progress-fill-radius`, `--progress-fill`, `--progress-fill-shadow`, `--progress-track-color`, `--progress-track-shadow`                                 | The track of a progress bar, which can be lower than the bar, and the corners, colours and lines of both (5.6)                                                                                                                             |
  | `--progress-split`, `--progress-gap`, `--progress-stop`                                                                                                                                             | With `1` the track starts after the filled part, with this gap, and with a dot of this size at its end (5.6)                                                                                                                               |
  | `--progress-pulse`, `--progress-pulse-size`, `--progress-pulse-fill`                                                                                                                                | How a bar moves while the progress is not known: `progress-bounce`, `progress-run` or `progress-stripes` (a pattern of 28px) with a time and an easing, how long the moving part is, and its colour (5.6)                                  |
  | `--ring-width`, `--ring-cap`, `--ring-track-opacity`, `--ring-gap`                                                                                                                                  | The ring of a scan or an upload in the header bar, in a box of 16, and the gap between its two parts (5.6)                                                                                                                                 |
  | `--popover-shadow`, `--popover-padding`, `--popover-arrow`                                                                                                                                          | The shadow and edge of menus and popovers, the room in those without a menu, and with `1` an arrow on that of a scan (5.6)                                                                                                                 |
  | `--popover-motion`, `--popover-shift`, `--popover-scale`                                                                                                                                            | How long menus and popovers take to open, `0s` for at once, and from where and which size (5.6)                                                                                                                                            |
  | `--drop-border`, `--drop-radius`, `--drop-tint`                                                                                                                                                     | The card that shows when files are dragged over the window: its line, its corners and a colour over its background (5.6)                                                                                                                   |
  | `--icon-size`                                                                                                                                                                                       | How large a skin's own icons are in the room for them, such as `80%`; `contain` fills it (5.6)                                                                                                                                             |
  | `--icon-menu`, `--icon-back`, `--icon-forward`, …                                                                                                                                                   | An icon of the system instead of the app's: `url("data:image/svg+xml,...")`, any SVG, drawn in the colour of the text. The names are below (5.6)                                                                                           |
  | `--focus-ring`                                                                                                                                                                                      | The outline of what has the keyboard focus                                                                                                                                                                                                 |
  | `--focus-width`, `--focus-offset`, `--focus-lines`, `--focus-inner`                                                                                                                                 | How thick that outline is and how far away; with `2` lines the second, in the inner colour, fills the room between (5.6)                                                                                                                   |
  | `--background-album-art`, `--default-art-color`                                                                                                                                                     | A placeholder for album art                                                                                                                                                                                                                |
  | `--app-top`, `--app-bottom`                                                                                                                                                                         | The room the app's bars take above and below a page                                                                                                                                                                                        |

  The icons a skin can replace, each on its own, are `--icon-` with: `menu`, `back`, `forward`, `close`, `search`, `more`, `home`, `artists`, `albums`, `playlists`, `browse`, `plugin`, `library`, `people`, `appearance`, `play`, `pause`, `next`, `previous`, `shuffle`, `heart`, `loved`, `cd`, `speaker`, `cast`, `computer`, `phone`, `upload`, `disconnect`, `external-link`, `check`, `info`, `redo`, `trash`, `sun`, `moon`, `hq`. One it leaves out stays the app's.

## Developing

On the dev server (`pnpm start`), load a plugin straight from its own folder
without uploading it. Serve the folder with CORS, for example on port 5174,
and in the browser console:

```js
await loadPlugin('http://localhost:5174/');
```

The plugin shows in Preferences › Plugins as _from a dev server_. Call it
again after a change; reload the app when you changed a custom element.
Production builds leave `loadPlugin` out.

## Trust

A plugin runs in the same page as JSMusicDB. It can do anything the app can:
read the Last.fm and ListenBrainz session, call any API and change the page.
The host never hands out a token, but it cannot stop a plugin from looking
for one. So:

- only the server's plugin managers can install plugins, and a new plugin
  starts turned off;
- Preferences › Plugins warns about this, shows what each plugin asks for,
  and lets every person turn any plugin off on their own device;
- `permissions` are informative until plugins run in a sandbox, which
  they don't yet. Keep to the host
  API and a plugin will keep working then.

## Offline and updates

The service worker keeps plugin files, which never change at a given URL,
and the app keeps the last list of plugins, so plugins also work offline.
When a plugin is installed, updated, turned on or off or removed, the server
says so (`plugins.changed`) and open apps follow without a reload: the old
version stops, and the new one starts.
