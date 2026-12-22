# Plan: JSMusicDB on format 2

Status: done on this branch, for the next major. Part of the move to
format 2 described in scanner.py's `fileformat-plan.md`. Depends on MusicDBCore 4.0.0 and node-mp3stream 7.0.0
(API spec 7.0.0); released together with node-mp3stream 7.0.0.

## Why

scanner.py 3.0.0 writes the collection as `node-music.v2.json`, in a new
format, and looks up missing MusicBrainz IDs after each scan. MusicDBCore
4.0.0 reads that format and keeps the public maps JSMusicDB uses
(`mdb.artists[escapedName]`, `mdb.albums["artist|album"]`, `mdb.tracks[id]`),
so routes and most components don't change. What does change:

- the file name, in the fetch and in the service-worker refresh
- track IDs: format 2 IDs are shorter, and IDs saved before the upgrade
  have to be converted
- a new scan status, `looking-up`, and a button to start a lookup
- what to tell a user whose server is too old
- art for albums without a MusicBrainz ID

## What changes

### Loading the collection (`src/components/musicdb/index.ts`)

- `COLLECTION` becomes `${server}/data/node-music.v2.json`.
- `SourceCollection` is MusicDBCore's format 2 type; `SourceTree` goes.
- On a 404, read `/version` (`getServerVersion`). Below 7.0.0, fail with
  "Your node-mp3stream server is too old for this version of JSMusicDB:
  update it to 7.0.0 or later". Otherwise keep "music data file not found".
- MusicDBCore rejects a file without `version: 2` with the code
  `UNSUPPORTED_FORMAT`; show the same "update node-mp3stream" message.
- Show those messages where "music data file not found" shows today
  (`initMusicDB` in `src/LitMusicdb.ts` only logs it; check what the user
  sees).

### Service-worker refresh (`src/LitMusicdb.ts`)

`_initServiceWorkerRefresh` reloads when `updatedURL` includes
`node-music.json`. `node-music.v2.json` doesn't contain that string. Match
`node-music.v2.json`. The Workbox route in `vite.config.js` (around line
285, cache `node-music`, with `broadcastUpdate`) matches
`/.*\/node-music\.json$/`. Change it to `/.*\/node-music\.v2\.json$/`, or
the new file is neither cached nor reported as updated. Rename the cache
(`node-music-v2`) so the old entry doesn't linger.

### Track IDs saved before the upgrade

Format 2 IDs are 16 hex characters. A format 1 ID converts with MusicDBCore's
`trackIdFromV1(id)` (async, `crypto.subtle`). Convert where a saved ID is
looked up:

| Where | Change |
| --- | --- |
| `tracksByIds` (`src/components/plugins/plugin-playlist-source.ts`) | When `getTrackById(id)` finds nothing, convert and try again. Keep the order of the IDs. |
| `findTrack` / `library.track(id)` (`src/plugins/host.ts`) | The same. |
| The current playlist in IndexedDB (`CURRENT_PLAYLIST`, `src/utils/player.ts`) | Holds whole track objects with format 1 IDs. On load, map each track to the collection's track by its converted ID; drop tracks that aren't found. |
| Saved playlists, if any are stored by ID | Check `src/components/playlists/` and convert the same way. |

The host should give plugins the converted ID, so a plugin that saves it
again stores the new one.

### Scan status and the lookup button

- `src/api/node-mp3stream/events.ts`: `isLibraryScanEventData` accepts
  `looking-up` (regenerate the types from spec 7.0.0 first: `pnpm run
  spec:generate`).
- `src/components/scan-progress/scan-progress.ts`: show "Looking up
  MusicBrainz IDs… n%" for `looking-up`. The library is usable then: the
  collection is already written.
- `src/components/settings/collection-preferences.ts`: a second action under
  Rescan, "Look up MusicBrainz IDs", described as "Find missing MusicBrainz
  IDs for artists and albums". It calls `POST /lookup`
  (`startMusicBrainzLookup`; add it next to `startLibraryScan` in
  `src/utils/node-mp3stream.ts`).
- Both buttons are disabled while the status is `scanning` or `looking-up`.
  The lookup button reads "Looking up…" during `looking-up`.
- When the lookup ends, the scanner has rewritten the file, and the
  service-worker refresh reloads the collection.

### Art for albums without a MusicBrainz ID

The server-art provider (`src/components/album-art/provider/mp3stream.ts`)
asks node-mp3stream's cache by `mbid` and gives up without one.
art-downloader 2 names art for albums without an ID after the album key
from the collection. Ask by `album.mbid || album.key`. The other providers
keep using the `mbid` only.

### Collabs and track artists

MusicDBCore 4.0.0 lists an album with several album artists under each of
them, and gives `Album.credit`, `Album.artists`, `Track.credit` and
`Track.artists`. `Album.artist` and `Track.artist` stay, as the first
artist.

- Show `credit`, not `artist.name`, wherever an album or track artist is
  shown as text: album headers, album lists and grids, the player,
  now-playing, search results, track lists. `Track.trackArtist` is gone;
  use `Track.credit`.
- Links to an artist go to `album.artist`, as now. Later: link each artist
  of a credit.
- An artist's page lists albums where the artist is one of the album
  artists. "Appears on" (albums of others with a track by this artist) can
  come later; MusicDBCore has the links.

### Plugin API

`src/plugins/host.ts` turns collection tracks into the plugin track shape
(`docs/PLUGINS.md`, "A track"):

- `file` is `track.source.url`: the same path as before (MusicDBCore puts
  `folder` and `file` together).
- `artist` is the track's credit, `albumArtist` the album's credit.
- `mbid` stays the album's MusicBrainz ID. Add `trackMbid` (the release
  track ID) and `artists` (names, in order). Document them with "Since API
  <version>".
- `id`: document that IDs are 16 hex characters since this version, and
  that `library.track` still finds a track by an old ID.

### Other places to check

- `src/utils/drop/`: dropped files are local tracks; check that nothing
  there builds a collection track from format 1 fields.
- `src/components/settings/naming-scheme-preferences.ts` and the upload
  dialog: `replaces` takes `track.source.url`, which is unchanged.
- `src/utils/drop/test-helpers.ts` builds a collection "as musicdbcore has
  them": update it to MusicDBCore 4.0.0's models.
- `docs/DOMAIN.md` and `docs/EVENTS.md`: update anything that describes
  `node-music.json` or the scan statuses.

## Tests

- Loading: a format 2 file loads; a 404 with an old server version shows
  the update message; a format 1 file shows it too.
- `tracksByIds` and `library.track` find a track by a format 1 ID, and
  give the new ID back.
- The current playlist saved with format 1 IDs comes back after the
  upgrade.
- Scan progress shows `looking-up`; the lookup button calls `POST /lookup`
  and is disabled while scanning or looking up.
- The service-worker message for `node-music.v2.json` reloads the
  collection.
- The art provider asks by album key when there is no `mbid`.

## Documentation

- README: JSMusicDB needs node-mp3stream 7.0.0 or later.
- `docs/PLUGINS.md`: the track fields and IDs above.
- `docs/CHANGELOG.md`: the major version, with "update node-mp3stream to
  7.0.0 first".

## Release

The next major, together with node-mp3stream 7.0.0. Order: scanner.py 3.0.x,
MusicDBCore 4.0.0, spec 7.0.0, then node-mp3stream 7.0.0 and JSMusicDB.
