# Starter

**Status:** built as a plugin, in the
[jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/starter)
repository, for JSMusicDB 4.7 and newer. This page says what it does and which parts of the
[plugin API](../PLUGINS.md) it uses; its README says how it works now.

An example with the most used parts of a plugin, to copy from: a page, a home
panel, a Now playing button, settings and storage. It remembers the tracks you
point out and plays them again. For the bare minimum, see
[Hello world](hello-world.md).

## What it does

- **Now playing** gets a star, _Remember this track_. Choosing it saves the
  playing track and shows a notification.
- **The home page** gets a panel, _Remembered with Starter_, with the last few
  remembered tracks and a link to all of them. With nothing remembered, the
  panel is empty.
- **Its page**, _Remembered tracks_, is in the _Plugins_ view at
  `/plugins/starter/remembered`. It opens with a greeting, lists every
  remembered track with its album art, and plays them all with _Play them_.

## Settings

| Key        | Type   | Title                   | Default |
| ---------- | ------ | ----------------------- | ------- |
| `greeting` | choice | Greeting                | Hello   |
| `shown`    | number | Tracks on the home page | 3       |

The greeting is _Hello_, _Welcome_ or _Hi_. The home page shows 1 to 10
tracks, and its panel redraws as soon as a setting changes.

## Storage

The tracks are kept in plugin storage on this device, under the key
`remembered`: up to 50, newest first. A track that is already in the list is
not added again and keeps its place.

## The manifest

```json
{
  "id": "starter",
  "name": "Starter",
  "version": "1.3.0",
  "description": "An example of every part of a plugin: a page, a home panel, a Now playing button, settings and storage.",
  "author": "Lucien Immink",
  "homepage": "https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/starter",
  "jsmusicdb": "^4.7",
  "entry": "index.js",
  "icon": "icon.svg",
  "permissions": ["library:read", "playback:read", "playback:control"],
  "contributes": {
    "pages": [
      {
        "path": "/remembered",
        "title": "Remembered tracks",
        "icon": "icon.svg"
      }
    ],
    "homePanels": [{ "id": "plays", "title": "Remembered with Starter" }],
    "nowPlayingActions": [
      { "id": "remember", "title": "Remember this track", "icon": "icon.svg" }
    ],
    "settings": [
      {
        "type": "choice",
        "key": "greeting",
        "title": "Greeting",
        "options": ["Hello", "Welcome", "Hi"],
        "default": "Hello"
      },
      {
        "type": "number",
        "key": "shown",
        "title": "Tracks on the home page",
        "min": 1,
        "max": 10,
        "default": 3
      }
    ]
  }
}
```

## What it uses from the host API

- **`host.pages.define`** for the page, a Lit element built with `host.lit`.
  The element's name ends with the plugin's version, so an update shows its
  new page without a reload.
- **`host.homePanels.define`** for the panel. The host gives it a `signal`,
  which ends its settings listener when the panel goes away.
- **`host.nowPlayingActions.define`** for the star.
- **`host.settings`** and **`host.storage`** for the settings and the list.
- **`host.player.playTracks`** for _Play them_, which is why it asks for
  `playback:control`.
- **`host.notify`** for the notification.
- **`host.styles`** and the app's `<album-art>` element, so its lists look
  like the app's own in light and dark.
