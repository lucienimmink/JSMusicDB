# Webhook scrobbler

**Status:** built as a plugin, in the
[jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/webhook-scrobbler)
repository, for JSMusicDB 4.7 and newer. This page says what it does and which parts of the
[plugin API](../PLUGINS.md) it uses; its README says how it works now.

Sends every scrobble to a URL of your own as JSON: for home automation, a log
you keep yourself, or a scrobbling service JSMusicDB does not know. It has no
UI apart from its settings.

## What it does

- **Each scrobble** is sent when the app counts a track as played. Last.fm or
  ListenBrainz need not be linked.
- **Each track that starts** is sent too when _Now playing_ is on.
- **Without a URL**, or with one that does not start with `http://` or
  `https://`, nothing is sent.

A request that fails is logged in the browser's console and not tried again,
so a scrobble is lost when the receiver is down or the device is offline.

## Settings

| Key          | Type    | Title                                            | Default |
| ------------ | ------- | ------------------------------------------------ | ------- |
| `url`        | text    | Webhook URL                                      | Empty   |
| `nowPlaying` | boolean | Now playing: also send each track when it starts | Off     |

## What it sends

A `POST` with `Content-Type: application/json`. For a scrobble:

```json
{
  "event": "scrobble",
  "track": {
    "id": "…",
    "title": "…",
    "artist": "…",
    "album": "…",
    "duration": 245
  },
  "loved": false,
  "listenedAt": 1765843200
}
```

For a track that starts:

```json
{ "event": "now-playing", "track": { "id": "…", "title": "…" } }
```

The examples are shortened: `track` is the whole track as
[PLUGINS.md](../PLUGINS.md) describes it. `listenedAt` is in seconds since the
epoch.

## What the receiver needs

The request comes from the browser, so the receiver has to allow requests from
your JSMusicDB's address (CORS). Answer the `OPTIONS` request that comes first
with:

- `Access-Control-Allow-Origin`: the address of your JSMusicDB
- `Access-Control-Allow-Headers`: `Content-Type`

Send `Access-Control-Allow-Origin` with the answer to the `POST` as well;
without it the browser reports the request as failed.

## The manifest

```json
{
  "id": "webhook-scrobbler",
  "name": "Webhook scrobbler",
  "version": "1.0.0",
  "description": "Sends every scrobble, and optionally every track that starts, to a URL of your own as JSON.",
  "author": "Lucien Immink",
  "homepage": "https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/webhook-scrobbler",
  "jsmusicdb": "^4.7",
  "entry": "index.js",
  "permissions": ["playback:read", "network:any"],
  "contributes": {
    "settings": [
      {
        "type": "text",
        "key": "url",
        "title": "Webhook URL",
        "maxLength": 2000,
        "default": ""
      },
      {
        "type": "boolean",
        "key": "nowPlaying",
        "title": "Now playing",
        "subtitle": "Also send each track when it starts",
        "default": false
      }
    ]
  }
}
```

`network:any` is there because the URL is yours to choose, so the manifest
cannot name it.

## What it uses from the host API

- **`host.player.on`**, for the `scrobble` and `track-change` events, with the
  `playback:read` permission.
- **`host.settings`** for the URL and the switch.
- **`host.signal`**, which stops a request that is under way when the plugin
  is turned off.
