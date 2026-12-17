# Plugin Support Plan

## Goal

Let people extend JSMusicDB without forking it. A plugin is a zip file that the
owner of a node-mp3stream server uploads to that server. Every JSMusicDB that
signs in to the server then loads it. A plugin can:

- add pages, with their own route, listed in a _Plugins_ view,
- hook into lifecycle events, such as the app starting, an account changing, a
  track starting or the library being rescanned,
- add small pieces of UI to the places the app offers for it, such as a panel
  on the home page or an action on the now-playing screen,
- keep its own settings, shown in Preferences.

This plan explores the idea: what a plugin looks like, what node-mp3stream and
JSMusicDB each need, the security trade-offs, and how to get there in small
steps. It ends with the open questions to answer before building it.

## Non-goals

- A public plugin store, ratings or automatic discovery. Plugins come from the
  server you sign in to, nowhere else.
- Changing or replacing the app's own pages, styles or behaviour. Plugins add
  to the app through the extension points it offers; they do not patch it.
- Plugins on the server. This plan is about code that runs in JSMusicDB.
  node-mp3stream only stores and serves the files.

## Constraints

- **The web platform first.** Use ES modules, custom elements, `EventTarget`,
  `AbortSignal` and CSS custom properties. Do not add a plugin framework or a
  general-purpose state or event library. This follows the same rule as the
  [event simplification](EVENTS.md).
- **CSS over JS.** Plugins style themselves with the app's CSS custom
  properties and shared stylesheets. The host never hands plugins a JavaScript
  theming API for what CSS can do.
- **Tokens never in URLs.** The node-mp3stream spec forbids putting an access
  token or refresh token in a URL. Loading plugin code must respect that.
- **A broken plugin must not break the app.** Playback, browsing and sign-in
  keep working when a plugin fails to load or throws.
- **Small steps.** Each phase below ships something usable on its own.

## What a plugin looks like

A plugin is a zip with a manifest at its root:

```text
lyrics-1.2.0.zip
├── plugin.json
├── index.js          the entry module
├── lyrics-page.js
├── lyrics.css
└── icon.svg
```

```json
{
  "id": "lyrics",
  "name": "Lyrics",
  "version": "1.2.0",
  "description": "Shows the lyrics of the playing track.",
  "author": "Jane Doe",
  "homepage": "https://example.com/jsmusicdb-lyrics",
  "jsmusicdb": "^4.4",
  "entry": "index.js",
  "icon": "icon.svg",
  "permissions": ["playback:read", "network:lrclib.net"],
  "contributes": {
    "pages": [{ "path": "/lyrics", "title": "Lyrics", "icon": "icon.svg" }],
    "nowPlayingActions": [{ "id": "show-lyrics", "title": "Lyrics" }],
    "settings": [
      {
        "key": "fontSize",
        "type": "number",
        "title": "Text size",
        "min": 12,
        "max": 32,
        "default": 18
      }
    ]
  }
}
```

- `id` is unique on the server, lowercase letters, digits and dashes. It also
  prefixes the plugin's routes, custom element names and storage, so plugins
  cannot clash with each other or with the app.
- `jsmusicdb` is the range of plugin API versions it works with. The plugin
  API's version is always the app's own version. The app skips a plugin
  whose range it does not satisfy and explains why in Preferences.
- `contributes` lists what the plugin adds, so the app can show the menu
  entries, actions and settings before the plugin's code has loaded, and only
  load the code when it is needed.
- `permissions` are shown to the person installing or enabling the plugin. In
  the first version they are informative, not enforced; see
  [Trust and security](#trust-and-security).

The entry module exports an `activate` function and, optionally,
`deactivate`:

```js
export async function activate(host) {
  host.player.on(
    'track-change',
    ({ track }) => {
      // …
    },
    { signal: host.signal },
  );

  host.pages.define('/lyrics', () => import('./lyrics-page.js'));
}

export function deactivate() {}
```

## node-mp3stream: storing and serving plugins

The server stores, checks and serves plugins; it never runs them. Both the
API spec and node-mp3stream change before any plugin can be shared, each in
its own document:

- [PLUGINS-API-SPEC.md](PLUGINS-API-SPEC.md): the endpoints, the manifest
  schema, the `plugins.changed` event and the security notes, released as
  spec 6.1.0.
- [PLUGINS-SERVER.md](PLUGINS-SERVER.md): who may manage plugins, the
  command line, storage, checking a zip, serving the files, and the tests.

In short: `GET /api/plugins` lists them, `POST /api/plugins` installs a zip,
`PUT /api/plugins/{id}/enabled` and `DELETE /api/plugins/{id}` manage them,
and `GET /plugins/{id}/{version}/{file}` serves the files without a token.
Only accounts that may manage plugins can change them.

## Loading plugin code without a token in the URL

`import()` cannot send an `Authorization` header, and the spec forbids tokens
in URLs. Three ways out:

1. **Public plugin files.** `/plugins/…` needs no sign-in. Plugin files are
   code and assets, not personal data, and the version in the URL makes them
   immutable. The list of plugins (`GET /api/plugins`) stays authenticated.
   This is the simplest option and works with the service worker and HTTP
   caching.
2. **Capability URLs.** Like `POST /api/media` for streams today: the app asks
   for an opaque, short-lived token per plugin and imports
   `/plugins/{token}/index.js`. The plugin's relative imports keep working
   because they resolve against that URL. This hides which plugins a server
   has, but caching and offline use get harder.
3. **Fetch and import from a blob.** The app fetches each file with the bearer
   token and imports a `blob:` URL. Relative imports inside the plugin break,
   so plugins would have to ship as a single bundled file.

Recommendation: option 1. Option 2 if a server owner must be able to hide
which plugins they run.

## JSMusicDB: the plugin host

A new `PluginService` in `src/services/`, provided through `@lit/context` like
the other services:

- After sign-in to node-mp3stream (`account-change` for `mp3stream`) and at
  startup, it reads `GET /api/plugins`. It does not block startup: the app is
  usable while plugins load.
- For each enabled, compatible plugin, it registers what the manifest
  contributes straight away: menu entries, routes, actions and settings rows.
- It imports a plugin's entry module the first time it is needed: at startup
  for plugins that listen to lifecycle events, or when you first open one of
  its pages.
- It calls `activate(host)` with a host object made for that plugin. Every
  listener a plugin registers uses `host.signal`. Disabling, updating or
  removing the plugin aborts that signal, calls `deactivate()` and removes its
  routes, menu entries and actions, without a reload.
- `activate` runs with a time limit and inside `try`/`catch`. A plugin that
  fails is marked as failed for this session and shown with its error in
  Preferences › Plugins. The rest of the app carries on.
- On `plugins.changed`, it reads the list again and applies the difference.

### The host API

The host is a narrow, versioned facade over the app's existing services. It
never hands plugins the services themselves, so the app can change its
internals without breaking plugins.

| Area          | What plugins get                                                                                                                                                      |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lifecycle     | `ready`, `account-change`, `visibility-change`, `theme-change`, `navigate`, `library-refresh`, `scan-progress`, `scan-finished`                                       |
| Playback      | Events: `track-change`, `playback-state`, `playlist-loaded`, `scrobble` and a throttled `progress`. Commands: play/pause, previous, next, seek, play or queue tracks  |
| Library       | Read-only: search, artists, albums, tracks and years, as plain objects                                                                                                |
| Navigation    | `navigate(path)`, the current route                                                                                                                                   |
| Pages         | `define(path, load)` for the pages listed in the manifest. A page is a custom element                                                                                 |
| UI extensions | Render functions for the extension points in the manifest (see below)                                                                                                 |
| Settings      | The plugin's own values, read and written by key, with a change event. The app renders the rows declared in the manifest, so plugins need no settings UI of their own |
| Storage       | A key-value store namespaced to the plugin, on top of IndexedDB                                                                                                       |
| Notifications | A small, non-blocking message ("Lyrics not found")                                                                                                                    |
| Styling       | The app's shared stylesheets (buttons, forms, boxed lists, panels) as `CSSStyleSheet`s to adopt, and its CSS custom properties                                        |
| Lit           | `host.lit`: the app's own `html`, `css`, `LitElement` and directives, so plugins do not ship a second copy of Lit                                                     |
| Meta          | `host.apiVersion`, `host.plugin` (its manifest), `host.signal`, `host.assetUrl(path)`                                                                                 |

Events use the same typed `on(type, listener, { signal })` pattern as the
existing services. Payloads are plain objects copied for plugins, never the
app's live objects. A plugin cannot change the playing track's data by
mutating what it received.

### Pages

- Plugin routes live under `/plugins/{id}/…`, so they never clash with the
  app's own routes. One route, `/plugins/:plugin/*`, shows every plugin
  page: the plugin's manifest says which paths it has, so nothing is added
  to the router while the app runs.
- A page is a custom element named `{id}-…`, defined by the plugin. The app
  renders it inside the usual outlet, with view transitions and the shared
  header.
- Pages are listed in a _Plugins_ view at `/plugins`, with the title and
  icon from the manifest. The view switcher in the header shows it only
  while a running plugin has a page, so it has room: the app's own views
  plus this one. Pages open as pushed pages on that view, with a back button
  to the list. The main menu keeps only Preferences › Plugins.
- When a page's code fails to load, the outlet shows a short error with a link
  to Preferences › Plugins, instead of an empty page.

### Extension points

Places where the app renders a slot for plugins, each listed in a
manifest's `contributes`:

- `homePanels`: a panel on the home page, below _Recently listened_.
- `nowPlayingActions`: a button on the now-playing screen.
- `albumActions`: an action on the album page and in Browse's tracks header.
- `artistActions`: an action on the artist page and in Browse's albums header.
- `trackActions`: an action in the track info dialog.
- `settingsPages`: a page in Preferences, for plugins whose settings do not fit
  the declarative rows.
- `playlistSources`: an entry on the Playlists page that makes a playlist,
  from a form of its own or from an outside service.

Start with the first two, and add more when a real plugin needs one.

### Styling

- Plugins use the app's CSS custom properties (`--primary`, `--background`,
  `--text-color` and so on), so they follow light, dark, system and the dynamic
  accent colour by themselves.
- They adopt the shared stylesheets from `host.styles` for buttons, forms and
  boxed lists, so they look like the rest of the app.
- Document the custom properties plugins may rely on and treat them as part of
  the plugin API: renaming one is a breaking change.

### Preferences › Plugins

A new page in Preferences, next to Accounts:

- An overview lists the server's plugins, one row each: icon, name and
  status (running, turned off, failed to load, needs another JSMusicDB). For
  the server's owner it also has the upload, to install or update.
- A row opens the plugin's own page, with a back button: version, author,
  description, the permissions it declares and its error when it failed; its
  switches, for this device on top of the server-wide one; its settings rows
  and settings pages; and, for the server's owner, remove.

### Offline and updates

- A Workbox runtime cache for `/plugins/…`, `CacheFirst` because the URLs are
  versioned, so plugins work offline like the rest of the app.
- The cached list of plugins is used when the server cannot be reached.
- Updating a plugin goes through `plugins.changed`. The app deactivates the old
  version and activates the new one. Like app updates, this can wait until no
  music is playing if a plugin asks for it.

## Trust and security

A plugin runs in the same page as JSMusicDB. Unless it is isolated, it can do
anything the app can do: read the node-mp3stream tokens, the Last.fm session
key and the ListenBrainz token from IndexedDB, call any API and change the
page. So installing a plugin means trusting its author, and every user of the
server trusts the server's owner with their Last.fm and ListenBrainz accounts.

Options, from simplest to safest:

1. **Trusted plugins in the page.** Only the server's owner can install them,
   the app shows who made a plugin and what it declares before you enable it,
   and every plugin can be turned off per device. Simple and powerful, but not
   isolated.
2. **Sandboxed pages, worker hooks.** Plugin pages run in a sandboxed `iframe`
   on another origin; lifecycle hooks run in a worker. Both talk to the app
   through `postMessage` with the same host API. The app keeps every secret to
   itself. Much safer, but pages cannot share the app's DOM, styles or Lit,
   and theming has to be passed across.
3. **Hybrid.** Start with option 1 and design the host API so that every call
   could also be a message: plain-object payloads, no live objects, no direct
   DOM access to the app. Option 2 can then come later without changing
   plugins much.

Recommendation: option 3. Ship trusted plugins first, behind a clear warning,
and keep the API message-friendly from day one.

Also:

- Keep secrets out of the host API. Plugins never get tokens or session keys,
  even in option 1. Give them a `host.server.fetch` for node-mp3stream that
  adds the token itself, for when a plugin needs the server.
- Content Security Policy: the app sets only `upgrade-insecure-requests` today.
  Plugins come from whatever server the user signs in to, so a strict
  `script-src` cannot list them in advance. Look at setting `script-src` at
  runtime per server (a CSP header from the app's host cannot depend on the
  user's server), or accept that plugin scripts are allowed from any HTTPS
  origin. In practice the server is chosen at sign-in anyway.
- A permission model enforced in option 2 (for example `network:{host}` mapped
  to the sandbox's `connect-src`). In option 1 permissions are informative
  only, and the app should say so.

## Developer experience

- **Types.** Publish the host API as a types-only package,
  `@jsmusicdb/plugin-api`, generated from the app's own TypeScript, with a JSON
  Schema for `plugin.json`.
- **Template.** A starter repository with a manifest, an entry module, one page
  and one now-playing action, built with Vite into a zip by `pnpm build`.
- **Dev loading.** On the dev server, `loadPlugin('http://localhost:5174/')`
  in the console loads a plugin straight from its own dev server, without
  uploading a zip, the same way `toggleLogin()` previews sign-in screens.
  Production builds leave it out.
- **Docs.** A `PLUGINS.md` with the manifest, the host API, the extension
  points, the CSS custom properties and the security model.

## Example plugins to prove the design

Build these alongside the host. Each one tests a different part:

- **Lyrics:** a now-playing action and an overlay on the album art; listens
  to `track-change` and follows the playback position; talks to an outside
  API. See [plugins/lyrics.md](plugins/lyrics.md).
- **Listening history:** a page and a home panel; reads the linked Last.fm or
  ListenBrainz account; caches answers in plugin storage. See
  [plugins/history.md](plugins/history.md).
- **Sleep timer:** a now-playing action and playback commands; settings rows.
- **Webhook scrobbler:** no UI at all; lifecycle events and a settings row
  for the URL.
- **Paste playlist:** a playlist source; turns a pasted list of track IDs
  into a playlist and plays it. It was built into the app until 4.4.2, and
  moves here to prove `playlistSources` and the play and queue commands.
- **Manual scrobbling:** a settings row and a settings page; holds back
  Last.fm scrobbles and sends them later. It was built into the app until
  4.5.1, and needs a way to hold back the app's own scrobble and to send
  signed scrobbles without seeing the secret. See
  [plugins/manual-scrobbling.md](plugins/manual-scrobbling.md).
- **Biography:** an artist action and an album action that open a host
  dialog; reads the library's MusicBrainz ids and shares the app's Last.fm
  and MusicBrainz calls. See [plugins/biography.md](plugins/biography.md).

Features waiting to become plugins are described in [`plugins/`](plugins/).

## Phases

Status, 14 December 2026: phases 2 to 5 are built in JSMusicDB, against
spec 6.1.0. node-mp3stream does not have the endpoints yet, so plugins can
only be tried with `loadPlugin()` on the dev server until it does. How to
write a plugin is in [PLUGINS.md](PLUGINS.md).

### 0. Spike

**Done.** Plugin files are public and versioned, and plugins are trusted
first, sandboxed later. Importing a plugin from another origin was tried in
Chromium with `loadPlugin()`.

Prove the risky parts in a throwaway branch: import a module from another
origin with CORS, add a route while the app runs, cache it in the service
worker and import it offline. Decide on [loading](#loading-plugin-code-without-a-token-in-the-url)
and on the [trust model](#trust-and-security).

### 1. Packaging and the server

Change the API spec as in [PLUGINS-API-SPEC.md](PLUGINS-API-SPEC.md), build
it in node-mp3stream as in [PLUGINS-SERVER.md](PLUGINS-SERVER.md), and
regenerate the client in JSMusicDB. This comes first: shared plugins need a
server to come from.

**Spec done** (6.1.0) and the client regenerated. **node-mp3stream to do.**

### 2. Host with lifecycle hooks

Add `PluginService`, the host API for lifecycle, playback, library, settings,
storage and notifications, and Preferences › Plugins with enable, disable and
errors. Ship the webhook scrobbler as the first example.

**Done**: `src/services/plugin-service.ts`, `src/plugins/host.ts` and
Preferences › Plugins. The webhook scrobbler is in the [jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins) repository.

### 3. Pages

Plugin routes, the _Plugins_ view in the header, shared styles and
`host.lit`. Ship the lyrics plugin.

**Done**, without the lyrics plugin: it needs `nowPlayingOverlays` and a
finer playback position (see [plugins/lyrics.md](plugins/lyrics.md)). The
_starter_ example has a page instead.

### 4. Extension points

Home panels and now-playing actions first. Ship listening stats and the sleep
timer.

**Done** for home panels and Now playing actions, shown by the _starter_
example. Listening history is built into the app since 4.6, so it is no
longer a plugin to ship; the sleep timer is not built.

Plugin API 4.7 adds artist and album page actions, `host.dialog`,
`host.lastfm`, `host.musicbrainz`, `host.language` and `host.sanitize`, for
the [biography](plugins/biography.md) plugin in the jsmusicdb-plugins
repository.

### 5. Developer kit

The types package, the template, `loadPlugin()` and `PLUGINS.md`.

**Done**: `loadPlugin()`, [PLUGINS.md](PLUGINS.md), the examples and
`pnpm plugin:zip`. **To do**: the types package, generated from
`src/plugins/api.ts`, and a template repository.

### 6. Isolation

Revisit sandboxed pages and worker hooks once real plugins show which APIs
they need.

## Risks

- **Security.** Plugins in the page can read every secret the app holds. This
  is the main reason for the hybrid approach and the warning in Preferences.
- **API lock-in.** Every event, command and CSS custom property plugins can
  see becomes something the app cannot change freely. Keep the first API
  small, and version it.
- **Startup time.** Plugins must not undo the small startup bundle. Load them
  after the app is usable, and pages only when opened.
- **Lit versions.** Plugins built against `host.lit` depend on the app's Lit
  version. A major Lit update becomes a plugin API change.
- **Element name clashes.** Two plugins, or two versions of one plugin, may
  define the same element. Requiring the `{id}-` prefix avoids the first;
  scoped custom element registries, where browsers support them, avoid the
  second.

## Open questions

- Who may manage plugins on node-mp3stream? Proposed in
  [PLUGINS-SERVER.md](PLUGINS-SERVER.md#who-may-manage-plugins): a per-account
  right, set from the command line, plus the command line itself.
- Are plugin files public, or behind capability URLs? The spec proposal
  makes them public.
- Is the trust model "trusted plugins first, sandbox later" acceptable for
  servers shared by several people?
- Should a person be able to install a plugin just for themselves, kept in the
  browser, without a server owner?
- Which extension points do the first real plugins need?
- Should the server sign plugins, or check them against a list of known
  authors?
