# Listening History as a Plugin

## Goal

Move listening history out of the app and into a plugin, so the owner of a
server decides whether it has it. A server without the plugin shows no trace
of it: no page, no link, no settings.

This plan says what moves, what the plugin host needs first, what to remove
from the app, and in what order. The work is in two repositories: this one
("the app") and
[jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins).
node-mp3stream does not need to change.

**Status:** part 1 is released as 4.11.0. Parts 2 and 3 are built. Left to do:
install the plugin from its zip on a real server, publish it as 1.0.0, and then
release 4.12.0 without listening history.

## What moves and what stays

| Part                                                                | Where it goes                                                      |
| ------------------------------------------------------------------- | ------------------------------------------------------------------ |
| The page at `/history/<period>`                                     | Plugin, at `/plugins/history/<period>`                             |
| _This week_ on the home page                                        | Plugin, as a home panel                                            |
| Source, period, only your collection                                | Plugin settings, in Preferences › Plugins                          |
| The hourly cache of answers                                         | Plugin, in `host.storage`                                          |
| The _Listening history_ link next to _Recently listened_            | Gone. The _This week_ heading links to the page instead            |
| _Recently listened_ on the home page, and its limit                 | Stays. It has its own code and does not use the history's          |
| Scrobbling, loved tracks, Last.fm and ListenBrainz sign-in          | Stays                                                              |
| Spreading calls to Last.fm and ListenBrainz (`history/limit.ts`)    | Host, so all plugins share one limit                               |
| Finding a service's names in the collection (`collection-match.ts`) | Split: the lookup goes to the host, choosing the art to the plugin |

## Decisions

- **No breaking change to the plugin API.** Everything the plugin needs can
  be added. A breaking change means version 5.0.0, because the API's version
  is the app's. All six existing plugins ask for `^4.7` or `^4.9`, so every
  one would stop until its owner uploads a new version. History gains nothing
  from that.
- **No change to the manifest schema.** It already allows everything the
  plugin's manifest uses, so the zip installs on any node-mp3stream that
  supports plugins today.
- **Two releases.** The first adds what the host lacks, and the plugin is
  published. The second removes history from the app. In between, owners can
  install the plugin and compare.
- **The plugin's id is `history`.** Old addresses and settings can then be
  carried over without asking the plugin.

What does break is for users: `/history` moves, and history is gone until
the server's owner installs the plugin. See [Migration](#migration).

## Part 1: the host (app, first release)

**Status:** released in 4.11.0. Only the optional note in
`api-spec` is left.

| #   | Gap today                                                                                                                               | Change                                                                                                                                                                                                               |
| --- | --------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | A page's path matches exactly, so `/month` needs a page of its own, and each one would be listed in the Plugins view.                   | A path may be a `URLPattern`, such as `/{:period}?`. The page's element gets `params`, such as `{ period: 'month' }`, and stays the same element when only they change.                                              |
| 2   | `host.accounts` says whether an account is linked, not whose it is.                                                                     | `host.accounts.user(service)` resolves with the user name, or `undefined`. It needs the permission `accounts:read`.                                                                                                  |
| 3   | `host.lastfm.get` keeps every answer until the app reloads. An hour later, or on _Try again_, the plugin would get the same old answer. | A third argument, `{ fresh: true }`, which neither reads nor keeps the answer.                                                                                                                                       |
| 4   | `host.listenbrainz` can only submit.                                                                                                    | `host.listenbrainz.get(path, params)`, for public data under `/stats/user/` only. It never sends the token. It resolves with `undefined` on a 204, which means there are no statistics yet.                          |
| 5   | `host.lastfm.get` sends every call at once. A month's timeline is 30 calls.                                                             | `lastfm.get` and `listenbrainz.get` go through the limiter: three at a time, 150 ms apart.                                                                                                                           |
| 6   | The library finds artists and albums by name one at a time, and tracks not at all.                                                      | `host.library.match(items)`: takes a list of `{ artist, album?, track? }` and resolves with the artist, album or track for each, or `undefined`. One call covers the 150 items of the rankings.                      |
| 7   | A home panel has a fixed heading without a link, and cannot hide.                                                                       | `homePanels.define(id, render, { link: { path, title } })` draws a link at the end of the heading. `homePanels.setHidden(id, hidden)` works as the one for Now playing buttons does.                                 |
| 8   | Plugins load when the app is idle, so a home panel pushes _Recently added_ down when it appears. The built-in panel keeps its place.    | `<plugin-home-panels>` remembers each panel's height on this device and keeps that room until the plugin has drawn its panel, failed or turned out not to run.                                                       |
| 9   | `host.styles` lacks styles the page uses.                                                                                               | Add `toggleGroup`, `tag`, `statusPage` and `pageTitle`, and document `<loading-indicator>` next to `<album-art>`.                                                                                                    |
| 10  | The page uses custom properties that are not documented for plugins.                                                                    | Document `--app-top`, `--app-bottom`, `--button-bg`, `--button-hover-bg`, `--button-active-bg`, `--hover-bg`, `--active-bg`, `--primary-subtle`, `--focus-ring`, `--background-album-art` and `--default-art-color`. |

### Where

| File                                                      | What changes                                                                                                                                                                                                                                                                                          |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/plugins/api.ts`                                      | The types and comments for 1 to 7 and 9.                                                                                                                                                                                                                                                              |
| `src/plugins/host.ts`                                     | Changes 2 to 7 and 9. User names come from `getLastFMUserName()`, and from `getLinkedListenBrainzUser()` with `getCachedListenBrainzUserName()` as fallback, as `getHistorySources()` does now.                                                                                                       |
| `src/services/plugins/routes.ts`                          | `matchPage(pages, path)`: the first page whose pattern matches, with its params. `pageAddress(path)`: the address without the variable part, for links; a page that always needs a value, such as `/track/:id`, has none and is not listed. A path without pattern characters matches as it does now. |
| `src/services/plugins/contributions.ts`                   | `pageTitle()` uses `matchPage()`. `homePanels()` passes the link on. Hidden panels get the prefix `homePanels:`, as bare ids are shared with the Now playing buttons.                                                                                                                                 |
| `src/services/plugin-service.ts`                          | `page()` uses `matchPage()` and returns the params.                                                                                                                                                                                                                                                   |
| `src/components/plugins/plugin-page.ts`                   | Keep elements by the page's pattern instead of the address, and set `params` each time the route changes.                                                                                                                                                                                             |
| `src/components/plugins/plugins-view.ts`                  | Link to `pageAddress(path)`: `/plugins/history`, not `/plugins/history/{:period}?`.                                                                                                                                                                                                                   |
| `src/components/plugins/plugin-home-panels.ts`            | The heading's link, with `.with-link` and `.header-link` moved from `src/styles/home.ts` to a shared style. Keeping a panel's room.                                                                                                                                                                   |
| `src/components/album-art/provider/metainfo.ts`           | `lastfmRead()` takes `{ fresh }`.                                                                                                                                                                                                                                                                     |
| `src/utils/limit.ts`                                      | Moved from `src/utils/history/limit.ts`. The host wraps its calls in it; album art does not use it, so it does not wait behind a timeline.                                                                                                                                                            |
| `src/utils/listenbrainz.ts`                               | A public read for change 4, with the `User-Agent` and 204 handling from `src/utils/history/listenbrainz.ts`.                                                                                                                                                                                          |
| `docs/PLUGINS.md`, and its copy in the plugins repository | All of the above.                                                                                                                                                                                                                                                                                     |
| `api-spec` (its own repository)                           | Optional: say in the description of a page's `path` that it may be a pattern.                                                                                                                                                                                                                         |

Tests go next to what they cover: `host.test.ts` (permission, `fresh`, which
ListenBrainz paths are refused, matching), `plugin-service.test.ts` (patterns,
params, hidden panels), and new tests for `<plugin-page>` (same element for
another period) and `<plugin-home-panels>` (link, kept room).

## Part 2: the plugin (jsmusicdb-plugins)

```text
plugins/history/
├── plugin.json
├── README.md
├── icon.svg
├── index.js          activate(): page, panel, settings
├── sources.js        linked accounts, and which one to read
├── lastfm.js         from src/utils/history/lastfm.ts
├── listenbrainz.js   from src/utils/history/listenbrainz.ts
├── buckets.js        from src/utils/history/buckets.ts
├── model.js          from src/utils/history/model.ts
├── cache.js          the hourly cache, on host.storage
├── resource.js       from history-resource.ts
├── art.js            which names and ids <album-art> gets
├── page.js           <history-page>, from history.ts
├── panel.js          <history-week>, from history-panel.ts
└── styles.js         from src/styles/history.ts
```

```json
{
  "id": "history",
  "name": "Listening history",
  "version": "1.0.0",
  "description": "What you listened to over a week, a month, a year or all time, from Last.fm or ListenBrainz.",
  "author": "Lucien Immink",
  "homepage": "https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/history",
  "jsmusicdb": "^4.11",
  "entry": "index.js",
  "icon": "icon.svg",
  "permissions": [
    "accounts:read",
    "library:read",
    "lastfm:read",
    "listenbrainz:read"
  ],
  "contributes": {
    "pages": [{ "path": "/{:period}?", "title": "Listening history" }],
    "homePanels": [{ "id": "this-week", "title": "This week" }],
    "settings": [
      {
        "key": "source",
        "type": "choice",
        "title": "Source",
        "subtitle": "Read your history from this account",
        "options": ["Last.fm", "ListenBrainz"],
        "default": "Last.fm"
      },
      {
        "key": "period",
        "type": "choice",
        "title": "Period to open with",
        "options": ["Week", "Month", "Year", "All time"],
        "default": "Week"
      },
      {
        "key": "homePanel",
        "type": "boolean",
        "title": "This week",
        "subtitle": "Show this week's top artist, top album and scrobbles on the home page",
        "default": true
      },
      {
        "key": "onlyOwned",
        "type": "boolean",
        "title": "Only your collection",
        "subtitle": "Leave out music that is not in your collection",
        "default": false
      }
    ]
  }
}
```

Points to watch while moving the code:

- **Plain JavaScript.** The plugins repository has no build step. Types go,
  and Lit's decorators become `static properties` and `customElements.define`
  inside a `define(host)`, as in manual scrobbling's `page.js`.
- **New element names.** The app already defines `history-nav` and
  `history-panel`. In the first release both exist at once, and defining a
  name twice throws.
- **Choices are labels.** Preferences shows a choice's value as its text, so
  the values are `Last.fm` and `All time`. The plugin maps them to its own
  ids; the address keeps `week`, `month`, `year` and `all`.
- **Settings.** The source row is hidden with `settings.setHidden` unless both
  accounts are linked, and the panel with `homePanels.setHidden`. Both follow
  `account-change`.
- **An empty week.** The host hides a panel only when its container is empty,
  so remove `<history-week>` when there is nothing to show.
- **The panel's cards.** The container is already inset, while on phones the
  cards swipe across the full width. Their margins need another look.
- **The collection loads later than the page.** `library.match()` waits for
  it. Show the rankings first and add links and art when it answers, and match
  again on `library-refresh`.
- **Ended days.** Counts of ranges that are over stay cached for good, as now.

### Tests

The logic moves with its tests: `history.test.ts` (477 lines) and
`collection-match.test.ts` (88) change from Vitest to `node:test`, with
`fake-host.mjs` extended by the new host calls.

The component tests (354 lines) cannot move as they are: the fake host's
`LitElement` is an empty class. Add `lit` and `happy-dom` as dev dependencies
and give the fake host the real Lit. The app tests its components with
happy-dom as well.

## Part 3: removing it from the app (second release)

**Delete** `src/components/history/`, `src/utils/history/` and
`src/styles/history.ts`: about 3,400 lines with their tests.
`src/styles/toggle-group.ts` stays: the main menu uses it too.

| File                                                                        | What changes                                                                                                                                                                                                                                |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/routes.ts`, `redirectFor()` in `src/utils/views.ts`                    | `/history{/:period}?` goes to `/plugins/history{/:period}?`, replacing the address.                                                                                                                                                         |
| `src/components/plugins/plugin-page.ts`, `src/services/plugin-service.ts`   | "There is no such plugin." becomes a message that helps: the plugin is not on this server or is turned off, and the server's owner can add it.                                                                                              |
| `src/components/header/header.ts`                                           | Remove the title for `/history`.                                                                                                                                                                                                            |
| `src/components/home/home.ts`, `src/styles/home.ts`                         | Remove `<history-panel>`, its setting and kept space, and the link next to _Recently listened_.                                                                                                                                             |
| `src/components/settings/settings.ts`                                       | Remove the _Listening history_ group, the _This week_ switch, and history from the texts about unlinking.                                                                                                                                   |
| `src/utils/settings.ts`                                                     | Remove the four `history…` settings.                                                                                                                                                                                                        |
| `src/services/plugins/device-state.ts`, `migrate-history.ts` (new)          | The migration below.                                                                                                                                                                                                                        |
| `vite.config.js`                                                            | Remove the history screenshots from the web app manifest. **Keep** the `NetworkOnly` rule for `user.gettop…` and `user.getinfo`: without it an old answer, kept for offline, would count as new in the plugin's own cache. Fix its comment. |
| `scripts/screenshots.mjs`, `scripts/screenshots-mocks.mjs`                  | Remove the history shot, its settings and the clearing of its cache. The mocks for _Recently listened_ stay.                                                                                                                                |
| `public/assets/`                                                            | Move the four history screenshots to the plugin's README, and take the Home shots again without _This week_.                                                                                                                                |
| `README.md`, `site-src/index.html`                                          | Listening history becomes a plugin you can add, with a link. Remove the screenshot section and the website tour's History tab.                                                                                                              |
| `docs/DOMAIN.md`, `docs/STYLEGUIDE.md`                                      | Mark the history terms as the plugin's. Examples that point at the history page point at the plugin.                                                                                                                                        |
| `docs/PLUGINS-PLAN.md`, `docs/plugins/history.md`, `docs/plugins/README.md` | Status: built as a plugin.                                                                                                                                                                                                                  |
| `docs/CHANGELOG.md`                                                         | Under _Removed_: what is gone, and how to get it back.                                                                                                                                                                                      |

Afterwards, search for `history` in `src`, `scripts` and `site-src`. Only the
browser's own history, the redirect and the migration should be left.

## Migration

**Settings.** `migrate-history.ts` runs once, when `PluginDeviceState` loads
and before it reads the plugins' settings:

1. Read the stored `historySource`, `historyPeriod`, `historyHomePanel` and
   `historyOnlyOwned`.
2. Write them as the settings of plugin `history`, with the values renamed
   (`lastfm` to `Last.fm`, `all` to `All time`). Leave what is already set
   there alone.
3. Remove the four old settings, and every `history:` key from the app's
   IndexedDB store. The plugin fetches its answers again.

It does not matter whether the plugin is installed. If that happens months
later, the settings are there.

**Addresses.** The redirect keeps bookmarks and old links working, for good.

**What users notice.**

| Who                                   | After the second release                                                                    |
| ------------------------------------- | ------------------------------------------------------------------------------------------- |
| Server with the plugin                | The same page and panel, listed in the Plugins view. Settings are in Preferences › Plugins. |
| Server without it                     | No history. An old link says the owner can add the plugin.                                  |
| node-mp3stream without plugin support | No history until the server is updated.                                                     |

A plugin is off after it is installed, so the release notes of both releases
should tell owners to install it **and** turn it on.

## Phases

| Phase | Where   | Work                                                                                 | Done when                                                                     |
| ----- | ------- | ------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| 1     | App     | Page patterns, and the home panel's link, hiding and kept room (1, 7, 8)             | The starter plugin still works unchanged                                      |
| 2     | App     | Accounts, Last.fm, ListenBrainz, limiter, matching, styles (2 to 6, 9, 10), and docs | **Released as 4.11.0**                                                        |
| 3     | Plugins | Logic and its tests                                                                  | `pnpm check` passes                                                           |
| 4     | Plugins | Page and panel, loaded with `loadPlugin()` next to the built-in page                 | Both show the same, in light and dark, on desktop and phone, for both sources |
| 5     | Plugins | README, screenshots, zip                                                             | **Published as 1.0.0**, and installed from the zip on a real server           |
| 6     | App     | Removal, redirect, migration, docs, website, screenshots                             | **Released as 4.12.0**; an update from 4.11 keeps the settings                |

Phases 1 and 2 are useful on their own: other plugins can use all of it.

## Risks

- **History disappears for people who cannot fix it.** Only the server's
  owner can install plugins. The gap between the two releases is there to give
  owners time.
- **The plugin is slower to start.** It loads when the app is idle, which can
  take some seconds. Opening its page by address loads it at once. The kept
  room (change 8) stops the home page from jumping.
- **User names are shared with plugins.** Plugins already run in the page with
  full access, so the permission informs rather than protects, like the other
  permissions except the equalizer's. `accounts.user()` does check it.
- **The API grows.** Page params, matching and the new styles cannot be
  renamed later without a major version.

## Open questions

1. **Is removing history a major version?** Recommended: no, 4.12.0. Only a
   change to the plugin API needs one, and manual scrobbling left the app in a
   minor version too. If it should be 5.0.0, first publish all plugins with
   `^4.7 || ^5.0` (or `^4.9`, `^4.11`), or they stop working.
2. **How long between the two releases?** Recommended: about a month, as
   owners have to act.
3. **Is _This week_ on by default?** In the app it is off. Recommended: on in
   the plugin, because the owner chose to add it and its heading holds the
   link to the page. People who changed the switch keep their choice.
