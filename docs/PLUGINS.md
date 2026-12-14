# Writing a plugin

A plugin adds pages, a panel on the home page, buttons on Now playing or
behaviour without UI to JSMusicDB. It is a zip that the owner of a
node-mp3stream server uploads in Preferences › Plugins. Everyone who signs in
to that server can then use it.

This page is for people writing plugins. Why plugins work the way they do is
in the [plugin plan](PLUGINS-PLAN.md); the server side is in
[PLUGINS-SERVER.md](PLUGINS-SERVER.md) and the endpoints in
[PLUGINS-API-SPEC.md](PLUGINS-API-SPEC.md).

Two complete examples are in [`examples/plugins/`](../examples/plugins/):

- **starter**: a page, a home panel, a Now playing button, settings and
  storage.
- **webhook-scrobbler**: no UI at all; it listens to scrobbles and posts them
  to a URL from its settings.

## A plugin

A folder with a `plugin.json` and an ES module:

```text
starter/
├── plugin.json
├── index.js
└── icon.svg
```

`pnpm plugin:zip examples/plugins/starter` writes
`dist-plugins/starter-1.0.0.zip`, ready to upload. Allowed files are `.js`,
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
  "jsmusicdb": "^4.7",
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
- `jsmusicdb`: the versions of the plugin API the plugin works with, such as
  `^4.7`. The app skips a plugin whose range does not include its
  `PLUGIN_API_VERSION` (`4.7.0` now) and says so in Preferences.
- `entry`: the module the app imports.
- `permissions`: what the plugin uses, shown in Preferences. They are **not
  enforced** yet; see [Trust](#trust).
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

| Event             | Payload                                            |
| ----------------- | -------------------------------------------------- |
| `track-change`    | `{ track }`, once per new track                    |
| `playback-state`  | `{ state }`: `playing`, `paused` or `stopped`      |
| `progress`        | `{ position, duration }` in seconds, once a second |
| `playlist-loaded` | `{}`                                               |
| `scrobble`        | `{ track, loved, listenedAt }`                     |

Commands: `play()`, `pause()`, `togglePlayPause()`, `previous()`, `next()`,
`seek(seconds)`, `playTracks(ids, { start, name })`, `queueTracks(ids)`.
State: `state`, `currentTrack()`, `currentTime()`.

A track:

```js
{
  id, title, artist, albumArtist, album, year, number, disc,
  duration, // seconds
  type,     // mp3, flac, …
  file,     // its path in the library on the server
  mbid,     // the album's MusicBrainz id, when known
  path,     // its album's page in the app
}
```

### Library: `host.library`

Read-only, all async: `search(query)` (artists, albums and tracks),
`artists()`, `artist(name)`, `albums(artist?)`, `album(artist, name)`,
`tracks(artist, album)`, `track(id)`. Artists and albums carry their `path`
in the app, to link to.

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
- It is in the main menu under _Plugins_, with its `title`, and opens as a
  pushed page with a back button. The header bar shows its title.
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

The panel shows under its `title`, below _This week_. The app calls the
function once per time the home page shows; `signal` aborts when the panel
goes. A panel that leaves its container empty takes no room.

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

### Storage: `host.storage`

A key-value store in IndexedDB, of the plugin's own, on this device:
`get`, `set`, `delete`, `keys` and `clear`. Values are anything IndexedDB
can store.

### Everything else

- `host.notify(message)`: a short message at the bottom of the window.
- `host.navigation.navigate(path)`, `host.navigation.route`.
- `host.server.fetch(path, init)`: a request to the signed-in node-mp3stream
  server, such as `/proxy?remote=…`. The host adds the sign-in; plugins never
  see a token.
- `host.assetUrl('icon.svg')`: the URL of a file in the plugin.
- `host.plugin`: a copy of the manifest. `host.apiVersion`: the API version.

## Styling

Plugins follow the app's look with CSS, never with script:

- **Shared stylesheets**, as `CSSStyleSheet`s to adopt in a shadow root:
  `host.styles.buttons` (`.btn`, `.btn-primary`, `.btn-secondary`,
  `.btn-destructive`), `forms`, `boxedList` (`.boxed-list`, `.row`),
  `container`, `headers` (`h2.header`) and `smallMuted`. With
  `host.lit.LitElement`, list them in `static styles`.
- **Lit**: `host.lit` has `html`, `svg`, `css`, `render`, `nothing`,
  `noChange`, `unsafeCSS`, `LitElement`, and the `classMap`, `styleMap`,
  `ifDefined` and `repeat` directives. Use it instead of bundling Lit.
- **Custom properties**: these follow light, dark and the accent colour taken
  from the album art by themselves. They are part of the plugin API: the app
  does not rename them in a minor version.

  | Property                                              | For                                  |
  | ----------------------------------------------------- | ------------------------------------ |
  | `--primary`, `--primary-hover`                        | The accent colour                    |
  | `--text-color`                                        | Text                                 |
  | `--background`, `--background2`, `--background3`      | The page, cards, raised surfaces     |
  | `--border-colour`                                     | Lines and borders                    |
  | `--error-color`, `--error-bg`                         | Errors                               |
  | `--dim-opacity`                                       | Dimmed text and icons                |
  | `--radius-small`, `--radius-medium`, `--radius-large` | Corners                              |
  | `--card-shadow`, `--dialog-shadow`                    | Elevation                            |
  | `--colour-transition`                                 | Following the accent colour smoothly |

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
- `permissions` are informative until plugins run in a sandbox, a later
  phase of the [plan](PLUGINS-PLAN.md#trust-and-security). Keep to the host
  API and a plugin will keep working then.

## Offline and updates

The service worker keeps plugin files, which never change at a given URL,
and the app keeps the last list of plugins, so plugins also work offline.
When a plugin is installed, updated, turned on or off or removed, the server
says so (`plugins.changed`) and open apps follow without a reload: the old
version stops, and the new one starts.
