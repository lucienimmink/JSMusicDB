# Plugin support: node-mp3stream changes

**Status:** built in node-mp3stream. This page is the design from before that.

What node-mp3stream needs to store, check and serve plugins, built against the
endpoints in [PLUGINS-API-SPEC.md](PLUGINS-API-SPEC.md). The spec changes
first; this follows it. Together they are step 1 of the
[plugin plan](PLUGINS-PLAN.md#phases).

node-mp3stream never runs plugin code. It checks the zip, keeps the files and
serves them, and tells open apps when something changed.

## What exists today

The parts of the server this builds on, as of 6.0.1:

- **Routes** are registered in `src/app.ts`, with `protectedRoute()` for
  Bearer authentication and `validateJsonBody(operationId)` for JSON bodies.
  `src/openapi/registry.ts` lists every operation id the server implements,
  so the new operations must be added there for the contract test.
- **Uploads**: `POST /image` already takes `multipart/form-data` with a body
  limit and `c.req.parseBody()`. Plugin uploads work the same way.
- **Server-sent events**: `publishSse(event, data)` in
  `src/modules/sseClients.ts` sends to every open `/stream`.
- **Accounts** are rows in `public/data/secure/users.db` with a user name and
  a bcrypt hash. There are no roles. The JWT holds only `name`. Nothing in
  the repository creates accounts any more: the README still describes a
  first-run setup and `docker:setup`, but neither exists.
- **CORS** (`src/middleware/cors.ts`) answers `*` and allows `GET`, `POST`,
  `PUT` and `OPTIONS`.
- **Caching**: a middleware near the end of `app.ts` marks every `200` answer
  `public, max-age=31536000, immutable`, except a few listed paths.
- **Persistent data** lives in `public/data`, which Docker mounts as the
  `jsmusicdb-data` volume. `serveStatic` serves everything under `public`,
  and `denySecureFiles` hides `public/data/secure`.
- **Validation**: ajv and ajv-formats are already dependencies, used for the
  JSON bodies.

## Who may manage plugins

Plugins run in the app of every person who signs in, with access to their
Last.fm and ListenBrainz accounts (see
[Trust and security](PLUGINS-PLAN.md#trust-and-security)). So only the
server's owner should install them.

- **A `canManagePlugins` column** in the `users` table, `0` by default.
  Existing accounts get `0` when the server starts after the update; the
  migration adds the column if it is missing.
- **Account commands**, since none exist today: `pnpm users add <name>`
  asks for the password and whether the account may install plugins, and
  `pnpm users plugins <name> on|off` changes that later. Both work inside
  Docker with `docker exec`. The README is updated to match.
- **Checked per request**, from the database, not from a JWT claim. Taking the
  right away then works at once, without waiting for tokens to expire, and
  the JWT stays as it is.
- A `requirePluginManager` middleware after `bearerAuth` answers `403` with
  `PluginForbidden`. `GET /api/plugins` uses the same lookup for `canManage`,
  and leaves disabled plugins out of the list for everyone else.

## Command line

For servers where nobody wants to upload through the app, and for the
owner's first plugin before any account may manage plugins:

```sh
pnpm plugins list
pnpm plugins install ./lyrics-1.0.0.zip
pnpm plugins enable lyrics
pnpm plugins disable lyrics
pnpm plugins remove lyrics
```

The commands use the same module as the endpoints, so a zip that the command
line accepts is a zip the endpoint accepts. They write to the same folder as
the running server and tell it through a `.changed` file that it watches with
chokidar (already a dependency), so open apps get `plugins.changed` without a
restart.

## Storage

```text
public/data/plugins/
├── plugins.json             which plugins are installed and enabled
├── lyrics/
│   └── 1.0.0/               the unpacked zip
│       ├── plugin.json
│       └── index.js
└── .incoming/               uploads being checked, never served
```

`plugins.json`:

```json
{
  "lyrics": {
    "version": "1.0.0",
    "enabled": true,
    "installedAt": "2026-12-14T10:12:00.000Z",
    "installedBy": "owner"
  }
}
```

- Under `public/data`, so plugins survive a Docker image update like the
  database and the art cache.
- `plugins.json` is written to a temporary file and renamed, so a crash never
  leaves half of it.
- **Not served by `serveStatic`.** `denySecureFiles` gets a second root,
  `public/data/plugins`, so `/data/plugins/…` answers `404`. Plugin files only
  go out through `GET /plugins/…`, which checks the enabled state and sets
  the headers.

## Installing a zip

One module, `src/modules/plugins.ts`, used by `POST /api/plugins` and by the
command line.

1. **Limits on the upload**: `bodyLimit` at 5 MiB for the zip, as for art.
2. **Read the zip** with a small, maintained reader that gives each entry's
   name, size and type before unpacking it (yauzl, or fflate's streaming
   unzip). No shelling out to `unzip`.
3. **Check every entry before writing anything**, and collect every problem:
   - at most 200 entries and 20 MiB unpacked; stop reading an entry once it
     goes over, whatever its header claims;
   - names are relative, use `/`, have no `..`, no leading `/`, no drive
     letter, no `\` and no NUL;
   - no two names that are the same when case is ignored, for case-insensitive
     file systems;
   - no symbolic links (from the entry's external attributes) and no
     directories other than those implied by file names;
   - only the extensions in the spec's content type table;
   - `plugin.json` at the root, valid JSON, and valid against
     `PluginManifest` from the bundled spec
     (`src/generated/openapi/openapi.json`), compiled once with ajv;
   - `entry`, `icon` and every icon in `contributes` exist in the zip;
   - every `.js` file is valid UTF-8.
4. **Compare with what is installed**: same `id` and version is a `409`; same
   `id` and a different version is an update.
5. **Unpack** into `.incoming/{random}/`, with `0o644` files and `0o755`
   folders, then rename it to `{id}/{version}/`. The rename is on the same
   volume, so it is atomic.
6. **Update `plugins.json`**: a new plugin starts disabled, an update keeps
   the enabled state.
7. **Send `plugins.changed`** with `installed` or `updated`.
8. **Clean up**: remove the previous version's folder after an hour, so an
   app that read the list just before the update can still load the old
   files. At startup, remove `.incoming` and any version folder that
   `plugins.json` does not name.

Any failure in steps 3 to 6 removes the `.incoming` folder and leaves the
installed plugins as they were.

## Serving plugin files

`app.get("/plugins/:id/:version/*")`, before `serveStatic`:

- Look up `id` in `plugins.json`. Answer `404` unless it is installed,
  enabled and at that version.
- Resolve the rest of the path inside `public/data/plugins/{id}/{version}/`
  with the same decoding and `realpath` checks `denySecureFiles` uses, and
  answer `404` for anything outside it.
- `Content-Type` from the extension, `X-Content-Type-Options: nosniff`. The
  existing middleware already adds the immutable `Cache-Control`.
- SVG files also get `Content-Security-Policy: default-src 'none';
style-src 'unsafe-inline'; sandbox`, so an SVG opened on its own cannot run
  script on the server's origin.
- No `Authorization` needed and none read. The answer is the same for
  everyone.

## Other changes

- **CORS**: add `DELETE` to `Access-Control-Allow-Methods`, for
  `DELETE /api/plugins/{id}`. `*` stays: plugin files are public and loaded
  without credentials.
- **Events**: `publishSse("plugins.changed", { change, id, version })` after
  every install, update, enable, disable and remove, from the endpoints and
  from the command line.
- **Logging**: log who installed, enabled, disabled or removed which plugin
  and version, with the logger's existing escaping. Log rejected uploads with
  their problems, but not their file names unescaped.
- **`/version`** keeps working as it is. The app finds plugin support by
  calling `GET /api/plugins`, not by comparing versions.
- **README**: a _Plugins_ section on installing, the plugin manager right and
  the trust warning: a plugin can do anything the app can do for everyone
  who signs in.

## Tests

- **Unit**, `test/unit/plugins.test.ts`, with zips built in the test:
  a valid plugin; a path with `..`; an absolute path; a symlink; a name that
  clashes when case is ignored; an entry over the size limit that claims to
  be small; too many entries; a forbidden extension; a missing `entry`; an
  invalid manifest, with all of its problems reported; an update that keeps
  the enabled state; a failed install that leaves the previous version in
  place.
- **Integration**, in `test/integration/app.test.ts`: list, install, enable,
  disable and remove as a plugin manager; `403` for the same calls from
  another account; `401` without a token; serving a file with its headers;
  `404` for a disabled plugin, an unknown version, `..` in the path and
  `/data/plugins/…`; a `plugins.changed` event on `/stream`.
- **Contract**: the new operation ids in `registry.ts`, so
  `test/contract/openapi.test.ts` checks that each one is implemented.

## Later: lyrics

For the [lyrics](plugins/lyrics.md) plugin, once the spec has `POST
/api/lyrics`:

- **Sidecar files**: `Track Name.lrc` next to the audio file, found with the
  same path checks as `POST /api/media`.
- **Tags**: `USLT` and `SYLT` in MP3, `LYRICS` in FLAC and Ogg, `©lyr` in M4A.
  The scanner (scanner.py, with mutagen) already opens every file; it could
  write a `hasLyrics` flag into `node-music.json` so the endpoint only reads
  tags for tracks that have them, and the app can hide the lyrics button
  without asking.
