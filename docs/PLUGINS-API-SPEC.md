# Plugin support: API spec changes

**Status:** released as spec 6.1.0 and built in node-mp3stream and JSMusicDB.
This page is the design from before that.

What the [node-mp3stream OpenAPI spec](../api-spec/openapi.yaml) needs before
anyone can build plugins that work on every server. The spec lives in its own
repository (`node-mp3stream-openapi-spec`) and is a submodule of both
JSMusicDB and node-mp3stream, so it changes first. Both projects then generate
their types from it.

This is step 1 of the [plugin plan](PLUGINS-PLAN.md#phases). The server side
is in [PLUGINS-SERVER.md](PLUGINS-SERVER.md).

## Order of work

1. Change the spec as described here and release it as **6.1.0**. Everything
   is new and optional: existing clients and servers keep working, so it is a
   minor version.
2. node-mp3stream: `pnpm spec:generate`, then build the endpoints until
   `pnpm test` passes, including the contract test. Release it as 6.1.0.
3. JSMusicDB: `pnpm spec:generate`, then build `PluginService` on the
   generated client.

A JSMusicDB that talks to an older server gets a 404 from `GET /api/plugins`
and treats that as "no plugins". It does not need to read `/version` first.

## What changes

| Part           | Change                                                                     |
| -------------- | -------------------------------------------------------------------------- |
| `info`         | A _Plugins_ section in the description; version 6.1.0                      |
| Tags           | A new `Plugins` tag                                                        |
| Paths          | `/api/plugins`, `/api/plugins/{pluginId}`, `…/enabled` and `/plugins/…`    |
| Parameters     | `PluginId`, `PluginVersion`, `PluginFile`                                  |
| Schemas        | `PluginManifest` and its parts, `Plugin`, `PluginList`, `PluginsChanged…`  |
| Responses      | `PluginInvalid`, `PluginForbidden`, `PluginNotFound`, `PluginConflict`     |
| `/stream`      | A `plugins.changed` event, with an example                                 |
| Security notes | Plugin files are public; managing plugins needs a plugin manager's account |

## The _Plugins_ section in `info.description`

Next to _Authentication_, _Media delivery_ and _Remote playback_:

- A plugin is a zip with a `plugin.json` manifest. node-mp3stream stores and
  serves plugins. It never runs their code: JSMusicDB does.
- The list of plugins needs a Bearer token. Plugin files do not: they are
  code and assets, never personal data, and browsers load them with
  `import()`, which cannot send an `Authorization` header. This keeps the
  rule that tokens never go in a URL.
- Plugin file URLs contain the plugin's version, so a file at a given URL
  never changes and may be cached for good.
- Only accounts that may manage plugins can install, enable, disable or
  remove them. The spec does not say how a server decides that; it only
  answers `403` to other accounts and tells the client through
  `canManage`.

## Endpoints

All under the `Plugins` tag.

### `GET /api/plugins` · `listPlugins`

Bearer token. Plugin managers get every installed plugin, enabled or not, so
Preferences can show them the disabled ones. Other accounts get only the
enabled plugins, so the list does not tell them which other plugins a server
has (since 6.1.1).

```json
{
  "canManage": true,
  "plugins": [
    {
      "manifest": {
        "id": "lyrics",
        "name": "Lyrics",
        "version": "1.0.0",
        "…": "…"
      },
      "enabled": true,
      "installedAt": "2026-12-14T10:12:00.000Z",
      "baseUrl": "/plugins/lyrics/1.0.0/"
    }
  ]
}
```

- `canManage` says whether this account may change plugins, so the app knows
  whether to show the upload and enable buttons.
- `baseUrl` is relative to the server. The app imports
  `new URL(manifest.entry, serverUrl + baseUrl)`.
- `200`, `401`.

### `POST /api/plugins` · `installPlugin`

Bearer token, plugin manager only. `multipart/form-data` with one `file` field
holding the zip, the same shape as `POST /image`.

- Installs a new plugin, or replaces an installed one with the same `id` and a
  different version. A new plugin starts **disabled**, so nobody runs code the
  manager has not looked at; an update keeps the enabled state.
- `201` with the `Plugin` for a new plugin, `200` for an update.
- `400` (`PluginInvalid`) when the zip or its manifest is rejected, with every
  problem found in `error.details.problems`, so the manager can fix them all
  at once:

  ```json
  {
    "error": {
      "code": "PLUGIN_INVALID",
      "message": "The plugin was not installed",
      "details": {
        "problems": [
          "plugin.json: id must match ^[a-z0-9]+(-[a-z0-9]+)*$",
          "lyrics.js: files of this type are not allowed"
        ]
      }
    }
  }
  ```

- `401`, `403` (`PluginForbidden`), `409` (`PluginConflict`) when that `id`
  and version are installed already, `413`, `415`.

### `PUT /api/plugins/{pluginId}/enabled` · `setPluginEnabled`

Bearer token, plugin manager only. Body `{ "enabled": true }`. Turns a plugin
on or off for everyone on the server. A device can still turn an enabled
plugin off for itself; that never reaches the server.

- `200` with the `Plugin`, `401`, `403`, `404` (`PluginNotFound`).

### `DELETE /api/plugins/{pluginId}` · `removePlugin`

Bearer token, plugin manager only. Removes the plugin and its files.

- `204`, `401`, `403`, `404`.
- `DELETE` is a new method for this API: the CORS description must list it.

### `GET /plugins/{pluginId}/{version}/{file}` · `getPluginFile`

No authentication (`security: []`). Serves one file of an installed, enabled
plugin.

- `{file}` is a path inside the plugin and may contain `/`, for plugins with
  folders (`pages/lyrics-page.js`). OpenAPI has no way to say that a path
  parameter spans segments, so the parameter's description says it, and the
  server matches the rest of the path. It is percent-encoded in the generated
  client; JSMusicDB never builds these URLs through the client anyway, only
  through `import()`.
- `200` with the file. Headers: `Content-Type` from the extension (see the
  table below), `X-Content-Type-Options: nosniff`, `Cache-Control: public,
max-age=31536000, immutable`, and `Access-Control-Allow-Origin: *`.
- `404` for a file, plugin or version that is not there, and for a disabled
  plugin. The answer is the same in each case, so it does not tell anyone
  which plugins a server has.

| Extension | `Content-Type`              |
| --------- | --------------------------- |
| `.js`     | `text/javascript`           |
| `.css`    | `text/css`                  |
| `.json`   | `application/json`          |
| `.svg`    | `image/svg+xml`             |
| `.png`    | `image/png`                 |
| `.webp`   | `image/webp`                |
| `.woff2`  | `font/woff2`                |
| `.txt`    | `text/plain; charset=utf-8` |
| `.md`     | `text/markdown`             |

## Parameters

- `PluginId`: path, string, `^[a-z0-9]+(-[a-z0-9]+)*$`, 2 to 64 characters.
- `PluginVersion`: path, string, a semantic version without build metadata
  (`1.2.0`, `2.0.0-beta.1`).
- `PluginFile`: path, string, 1 to 512 characters. A relative path inside the
  plugin; it may contain `/`.

## Schemas

### `PluginManifest`

The contents of `plugin.json`. It lives in the spec so that there is one copy:
node-mp3stream validates uploads against it with ajv, JSMusicDB gets its types
from it, and the plugin template publishes it as a JSON Schema for editors.

| Property      | Type                  | Required | Notes                                                       |
| ------------- | --------------------- | -------- | ----------------------------------------------------------- |
| `id`          | string                | yes      | Same pattern as `PluginId`                                  |
| `name`        | string                | yes      | 1 to 64 characters                                          |
| `version`     | string                | yes      | Same pattern as `PluginVersion`                             |
| `description` | string                | yes      | At most 500 characters                                      |
| `jsmusicdb`   | string                | yes      | A semver range of the plugin API (`^4.6`)                   |
| `entry`       | string                | yes      | A `.js` file in the zip                                     |
| `author`      | string                | no       |                                                             |
| `homepage`    | string, `uri`         | no       | `https` only                                                |
| `icon`        | string                | no       | An `.svg`, `.png` or `.webp` file in the zip                |
| `permissions` | array of string       | no       | `{area}:{scope}`, such as `playback:read` or `network:host` |
| `contributes` | `PluginContributions` | no       |                                                             |

`additionalProperties: false`, so a typo in a manifest is caught at upload,
not when someone opens the page.

### `PluginContributions`

One array per extension point, each item with an `id` or a `path`, a `title`
and an optional `icon`:

- `pages`: `{ path, title, icon? }`. `path` starts with `/`.
- `homePanels`, `nowPlayingActions`, `nowPlayingOverlays`, `artistActions`,
  `albumActions`, `trackActions`, `settingsPages`, `playlistSources`:
  `{ id, title, icon? }`.
- `settings`: an array of `PluginSetting`.

Unknown extension points are rejected. Adding one later is a minor spec
change, the same as adding an endpoint.

### `PluginSetting`

`oneOf` by `type`, all with `key` (`^[a-zA-Z][a-zA-Z0-9]*$`), `title` and an
optional `subtitle`:

- `boolean` with a boolean `default`.
- `number` with `min`, `max`, an optional `step` and a number `default`.
- `choice` with `options` (strings) and a `default` that is one of them.
- `text` with an optional `maxLength` and a string `default`.

### `Plugin`

`manifest` (`PluginManifest`), `enabled` (boolean), `installedAt`
(`date-time`) and `baseUrl` (string). All required.

### `PluginList`

`canManage` (boolean) and `plugins` (array of `Plugin`). Both required.

### `PluginsChangedEventData`

`change` (`installed`, `updated`, `enabled`, `disabled` or `removed`), `id`
and, except for `removed`, `version`.

## The `plugins.changed` event

Added to the list in `/stream`, next to `library.scan-progress`, with an
example:

```text
id: 8476
event: plugins.changed
data: {"eventId":"8476","timestamp":"2026-12-14T10:12:00.000Z","data":{"change":"installed","id":"lyrics","version":"1.0.0"}}
```

The event carries no manifest. Clients read `GET /api/plugins` again, which
also answers whether they may see disabled plugins. A client that reconnects
to `/stream` reads the list again too, as it already does for renderers,
because events are not replayed.

## Later: lyrics from the server

Not needed for the first plugins. The [lyrics](plugins/lyrics.md) plugin can
start with an outside lyrics service, and only needs the server for lyrics
next to or inside the audio files:

- `POST /api/lyrics` · `getLyrics`, Bearer token, body `{ "path": "…" }`,
  the same relative library path `POST /api/media` takes. The path goes in
  the body and not the URL, like media.
- `200` with `{ "synced"?: string, "plain"?: string, "source": "sidecar" |
"tags" }`, `404` when the track has no lyrics, `400` and `403` for paths
  outside the library, as for media.

Add it as its own minor version when the lyrics plugin needs it.

## Checks before release

- `pnpm spec:lint` passes in the spec repository, in node-mp3stream and in
  JSMusicDB.
- The examples validate against their schemas.
- No new endpoint takes a token in its path, query or a URL it returns.
- `pnpm spec:check` passes in node-mp3stream and `pnpm validate` in
  JSMusicDB after regenerating.
