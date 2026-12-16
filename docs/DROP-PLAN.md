# Drop to Play Plan

## Goal

Let people drop audio files, folders and playlist files onto JSMusicDB and
hear them right away, then keep what they like by adding it to their
collection.

1. **Drop to play.** A drop stops what plays and opens its playlist,
   ready to play (changed from starting to play right away). A
   dropped folder with playable files becomes a playlist, which becomes the
   current playlist. Tracks that are already in the collection use the
   collection's metadata; other tracks use their own tags, with missing details
   looked up online. Cover art found in the folder comes before art found
   online. Playlist files (`.m3u`, `.m3u8` and `.cue`) become playlists too.
2. **Upload.** Dropped tracks that are not in the collection can be uploaded
   to node-mp3stream. A dropped track that _is_ in the collection can replace
   the collection's copy, when the user prefers the dropped file. This needs a
   new version of the API. The server writes the complete metadata into the
   uploaded files, so a rescan finds the same details that the user saw.
3. **Naming scheme.** Uploaded files and folders are renamed by a naming
   scheme that the user sets.

Each phase ships on its own. Phase 1 needs no server change.

## Decisions

These were open questions in an earlier draft of this plan.

- **Who may upload:** only accounts with the `upload` role. Admins have this
  role.
- **Tags on upload:** the server writes the metadata into the uploaded copy,
  so a rescan stays consistent with what the user saw. See
  [Writing tags](#writing-tags).
- **Playlist files:** a dropped `.m3u`, `.m3u8` or `.cue` file becomes a
  playlist. See [Playlist files](#playlist-files-m3u-m3u8-and-cue).
- **Existing library:** the naming scheme never applies to files already in
  the collection. This is out of scope.
- **WAV files:** not supported. They are not played and not uploaded.
- **Hidden track before track 1 in a cue sheet:** played as track 0.
- **Matched tracks play the dropped file.** The UI says so, because the
  dropped file can be different from the collection's copy, or better. The
  user chooses to keep the dropped file (in phase 2: replace the collection's
  copy with it) or to discard it and use the collection's copy. See
  [Dropped file or collection file](#10-dropped-file-or-collection-file).
- **Tags and naming follow foobar2000 and fooyin:**
  - Tags are written with foobar2000's keys. See
    [Writing tags](#writing-tags).
  - The naming scheme is a foobar2000 title formatting pattern. The default is
    `%album artist%/%album artist% - %album%/%album artist% - %album% - $ifgreater(%totaldiscs%,1,%discnumber%.,)$num(%tracknumber%,2) - %title%`.
    See [The scheme](#the-scheme).
- **Tag reader:** `music-metadata`, which node-mp3stream also uses. Loading
  speed is not a concern, and there is no need to write our own parser.
- **A dropped folder that matches a collection album stays a `dropped`
  playlist,** separate from the collection's album. Its files can differ from
  the collection's, and can be uploaded or replace the collection's copy, so
  the app must keep them apart.
- **Cue sheet albums need cue sheet support in node-mp3stream first.** Until
  the server supports cue sheets, cue sheet albums play when dropped, but
  cannot be uploaded. See
  [Cue sheets in node-mp3stream](#cue-sheets-in-node-mp3stream).

## Non-goals

- **Changing the user's own files.** JSMusicDB only reads the files that are
  dropped. Tags are written by the server, and only into its own uploaded
  copy (phase 2).
- **Renaming or moving files already in the collection,** including applying
  the naming scheme to the existing library. The naming scheme only applies
  to uploads. The one exception is a file the user chose to replace with a
  dropped file (phase 2).
- **Editing the collection in any other way.** To change the collection, you
  still change the files on the server and run a rescan, as
  [DOMAIN.md](DOMAIN.md) describes. Upload adds files to the server; the
  rescan does the rest.
- **Playlists on the server.** A dropped playlist file is played, and its
  tracks can be uploaded, but node-mp3stream does not store the playlist
  itself.
- **Internet radio.** `http(s)` entries in an `.m3u` file are skipped.
- **WAV files.** They are not played and not uploaded. A dropped `.wav`
  counts as a file that can't be played. A cue sheet that names a `.wav`
  file still finds the same rip converted to FLAC (see
  [Finding the `FILE`](#cue-sheets)).

## Constraints

- **The web platform first.** Use the drag and drop API, `File`,
  `FileSystemHandle` where it exists, `TextDecoder`, `URL.createObjectURL`
  and a Worker. Do not add an upload or drag-and-drop framework.
- **Do not block the page.** Tags are read in a Worker. The playlist file
  parsers run there too.
- **Tokens never in URLs.** This applies to uploads as well.
- **Playing local files never needs the server.** A dropped track plays even
  when node-mp3stream is offline.
- **Use the words in [DOMAIN.md](DOMAIN.md).** For example, say "current
  playlist", not "queue".

## Phase 1: Drop to play

**Status:** built (steps 1–7). _Replace in collection_ came with Phase 2.

Client only.

### 1. Dropping, and the other ways in

- **Drop target:** the whole app window, handled in `LitMusicdb`. Drags are
  only accepted when `dataTransfer.types` contains `Files`, so dragging text
  or links still behaves as before. While a drag is over the window, an
  overlay says _Drop to play_. It is not shown while a modal dialog is open.
- **Without a mouse:** _Open files…_ and _Open folder…_ in the main menu,
  through `<input type="file" multiple>` and `webkitdirectory`. Phones need
  these, since they cannot drop files. The menu items also make the feature
  accessible by keyboard.
- **From the operating system:** `file_handlers` in the PWA manifest
  (`vite.config.js`), for audio files and for `.m3u`, `.m3u8` and `.cue`.
  [`launch-queue.ts`](../src/utils/launch-queue.ts) passes
  `launchParams.files` to the same pipeline as a drop.

All three create the same `DropSource`, so everything after this step is
shared.

### 2. Reading what was dropped

`src/utils/drop/read.ts`

- In the `drop` handler, read each `DataTransferItem` **synchronously**.
  Browsers clear the items once the handler returns.
  - Chromium: use `getAsFileSystemHandle()`. A handle can be stored in
    IndexedDB, so a dropped playlist can resume after a restart (see step 8).
  - Otherwise: use `webkitGetAsEntry()`, then read the folders recursively
    with `createReader().readEntries()`, called repeatedly until it returns
    nothing.
- Result: a list of `{ file, relativePath, handle? }`, plus the dropped
  folder names.
- **Each file is sorted into one of four groups:**
  - **Playable:** a known audio extension or MIME type
    (`mp3 flac m4a mp4 aac ogg oga opus`) _and_
    `audio.canPlayType(mime) !== ''`.
  - **Playlist file:** `m3u`, `m3u8` or `cue`. See
    [Playlist files](#playlist-files-m3u-m3u8-and-cue).
  - **Art:** `jpg`, `jpeg`, `png` or `webp`. These are candidate cover art.
  - **Everything else** is ignored.

### 3. What a drop does

| Dropped                                        | Result                                                                                                                                    |
| ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| One playable file                              | A playlist of that one track, which starts playing.                                                                                       |
| Several files, or a folder with playable files | A playlist, sorted by disc, then track number, then natural path order. It replaces the current playlist and starts from the first track. |
| Several folders                                | One playlist, ordered by folder and then as above.                                                                                        |
| Playlist files, alone or in folders            | See [Which order wins](#which-order-wins).                                                                                                |
| Nothing playable                               | A toast: _Nothing to play in "…"_. The current playlist does not change.                                                                  |
| Some files not playable                        | Play the rest, and show a toast: _3 files skipped: this browser can't play them._                                                         |

**Playlist name:** the album, when all tracks share one album artist and one
album; otherwise the dropped folder's name; for a single file, its title.

**Large folders:** start playing as soon as the first track has its metadata,
and add the rest as they are read. `playlist-loading`, `playlist-loaded` and
`playlist-length-change` on the `PlayerService` already exist for this.

### 4. Reading tags

`src/utils/drop/tags.ts`, which runs in `src/workers/tags.worker.ts`.

- Use the browser build of `music-metadata` in the worker. It reads
  ID3v1/v2, Vorbis comments (FLAC, Ogg, Opus) and MP4 atoms from `Blob`
  slices, so it never reads the whole file.
- node-mp3stream reads tags with `music-metadata` too. So a dropped file and
  the same file after a scan give the same metadata, and matching (step 5)
  and uploads (phase 2) compare like with like.
- **Fields read:**
  - title, artist, album artist, album and year
  - disc and track number
  - duration, track gain and album gain
  - MusicBrainz release, artist and recording ids
  - embedded picture
  - sample rate, bitrate, channels and bits per sample
  - an embedded cue sheet (a FLAC `CUESHEET` comment)

  These are the same fields as the core `Track`, so the player's ReplayGain
  and sample-rate handling work without changes.

- **Fallbacks:** when a file has no tags, use its path:
  `Artist/Album/01 - Title.ext` or `Artist - Album/01 Title.ext`. The
  duration comes from `loadedmetadata` once the track plays.

### 5. Is it already in the collection?

`src/utils/drop/match.ts`

This only happens when the user is signed in and the collection has loaded
(`await musicdb`). Otherwise every track counts as not in the collection.

A track is matched in this order. The first match wins, and a match is only
accepted when the durations differ by **±2 s** or less.

1. **Album first.** Find the album with `getArtistByName(albumArtist)` and
   `getAlbumByArtistAndName`, preferring an album whose MusicBrainz release id
   is the same as the file's. Then find the track by disc and track number,
   or by `getTrackByAlbumAndName`.
2. **Track by artist and title:** `getTrackByArtistAndName`.

Names are compared the way [`collection-match.ts`](../src/components/history/collection-match.ts)
compares them: without case, and without a leading "The". Move that
normalisation into a shared helper, so history and drops cannot drift apart.

**Folders:** once most tracks of a folder match one album, use that album as
a hint for the rest. This catches tracks with small tag differences.

**When a track matches,** it gets the collection track's metadata: titles,
artists, album, gains and ids. Its album link, its loved state, its now
playing highlight, its scrobble names and its art cache are then the same as
when it is played from the collection. **The audio still comes from the
dropped file.** It is already on this computer, plays without the server, and
can be different from the collection's copy, or better. The UI says so, and
the user can choose the collection's copy in its place. See
[step 10](#10-dropped-file-or-collection-file).

**A dropped folder stays a dropped playlist,** even when every track matches
one collection album. It is not turned into an `album` playlist, because its
files are not the collection's files.

### 6. Looking up what is missing

`src/utils/drop/lookup.ts`. Only for tracks that are **not** in the
collection.

- Look up once per album, not once per track. Results are cached for the
  session.
- **Order:**
  1. With a MusicBrainz release id from the tags: `musicbrainzGet` for the
     release, with its recordings.
  2. Without one: Last.fm `getMetaInfo({ artist, album })` to get the release
     id, then step 1.
  3. Still nothing: use the tags and the path as they are.
- **What it fills in:** year, album artist, disc and track numbers, missing
  titles, and the MusicBrainz ids that art lookups need. **Tags always win**:
  a lookup only fills empty fields, and never overwrites a field that has a
  value.
- **Remember where each value came from:** keep the source of each field
  (`tag`, `cue`, `path`, `collection` or `lookup`). Phase 2 shows this and
  writes it.
- MusicBrainz asks for one request per second. Use the existing
  `musicbrainzFetch`, which handles that.
- Show the playlist straight away and fill the details in as they arrive. A
  lookup never delays playback.

### 7. Local tracks in the player

- Add a `LocalTrack` type in [`src/components/musicdb/`](../src/components/musicdb/).
  It has the same shape as `Track`, plus:
  - `local: { file, handle? }`
  - `segment?: { start, end? }`, in seconds. This is for cue sheet tracks
    (see [Segments in the player](#segments-in-the-player)).

  An unmatched local track gets a small stand-in `Artist` and `Album` with no
  `letter`, so the code can tell it apart: it has no album page to link to.

- `player.ts` `_getTrackURL`: for a local track, use
  `URL.createObjectURL(file)` and skip the `getServer()` check. Revoke the
  object URL when the player moves to another file. `player.crossOrigin` is
  harmless for `blob:` URLs.
- **Stalled stream recovery:** skip it for local tracks. A file cannot stall.
- **Album and artist links:** the now playing page, the player and the track
  rows show them only when the track has a collection album.
- **Scrobbling, loving a track and the Media Session** work by artist and
  title names, so they need no changes.

### 8. The dropped playlist

- Add a new `PlaylistType`: `'dropped'`, shown in the app as the playlist's
  name. `getNextPlaylist` gives it no continuation, like a pasted playlist.
- **ReplayGain:** when every track is from one album, set `playlist.album`,
  so the album gain is used.
- **Remember playlist:** a `blob:` URL does not survive a restart, and saving
  `File` objects to IndexedDB would copy whole albums into browser storage.
  So:
  - **With handles (Chromium):** save the handles, and the segment of each
    cue track. On restore, the player asks for
    `handle.requestPermission({ mode: 'read' })` on the first play, which is
    a user gesture. When the user says no, treat it as below.
  - **Without handles:** do not save the local tracks. On restore, the app
    shows _"Dropped files can't be resumed. Drop them again to play."_ in
    place of the playlist. Collection tracks that came from an `.m3u` file
    are saved as usual.
- **Playlists page and browse playlist:** list dropped tracks like any other,
  with a small label:
  - _Not in collection_ for unmatched tracks. Phase 2 hangs its upload action
    on this label.
  - _Dropped file · in collection_ for matched tracks that play the dropped
    file. The choice in [step 10](#10-dropped-file-or-collection-file) hangs
    on this label.

### 9. Cover art

**Order for a dropped album:**

1. **Art in the folder:** an image whose name is `cover`, `folder`, `front`,
   `album` or `albumart*`, in that order. Otherwise the largest image in the
   folder.
2. **Embedded art:** the picture in the tags, with the front cover first.
3. **Collection art:** for matched tracks, from the server, as `<album-art>`
   does today.
4. **Online:** `fetchArtForAlbum` with the release id that was looked up.

Steps 1 and 2 are both art from the folder, and both come before anything
online, as the goal asks. They also come before the collection's art, so the
user sees the art that came with what they dropped. For a cue sheet, the
folder is the cue file's folder.

- `<album-art>` gets a new `src` property. When it is set, the component uses
  that object URL and skips the providers. The accent colour, the album art
  overlay and the now playing page all read from `<album-art>`, so they pick
  it up without changes.
- Media Session artwork: pass the same object URL.
- Revoke art object URLs when the dropped playlist is replaced.

### 10. Dropped file or collection file

When a dropped track matches a collection track, the app plays the dropped
file and makes that visible. The user decides which copy to keep.

**What the UI shows:**

- **Track rows:** the _Dropped file · in collection_ label (see step 8).
- **Player and now playing page:** a _Dropped file_ chip while the audio
  comes from a dropped file. This is shown for matched and unmatched tracks,
  so the user always knows where the audio comes from.
- **Compare:** the label's popover puts the two copies side by side: type,
  bitrate, sample rate, bits per sample, channels and duration. The collection
  track already has these fields, and the dropped file gets them from
  `music-metadata`. The better value is marked, so the popover shows when the
  dropped file is the better copy.

**The choice,** for one track or for every matched track of the dropped
album:

- **Use collection file:** discard the dropped file.
  - The playlist entry becomes the collection track, and streams from the
    server.
  - If it is playing, it goes on from the same position.
  - The object URL is revoked, and the handle is not saved.
- **Keep dropped file:** go on playing the dropped file, and hide the
  question for this playlist. With phase 2 and `canUpload`, this choice
  becomes **Replace in collection**, which uploads the dropped file in place
  of the collection's copy (see [Replacing](#replacing-a-collection-file)).

Until the user chooses, the dropped file plays.

### 11. Tests and docs

- **Vitest with happy-dom:**
  - classifying files, sorting, naming playlists and path fallbacks
  - matching, with the duration tolerance and folder hints
  - lookups never overwriting tags
  - the order of art
  - the player's local-track branch
  - switching a matched track to the collection file while it plays

  `music-metadata` is mocked, with a few small real files in fixtures to
  test the worker.

- **[DOMAIN.md](DOMAIN.md):** add _Drop_, _Dropped playlist_, _Dropped
  file_, _Local track_, _In-folder art_, _Playlist file_, _Cue sheet_,
  _Segment_ and _Replace in collection_, and the `dropped` playlist type.
- **[CHANGELOG.md](CHANGELOG.md).**
- **[STYLEGUIDE.md](STYLEGUIDE.md):** the drop overlay follows the existing
  rules: shadows with `--card-shadow`, and colour transitions with
  `--colour-transition`.

## Playlist files: .m3u, .m3u8 and .cue

Part of phase 1, and still client only. It ships as its own steps, after
plain files and folders work (see [Steps](#steps)).

A playlist file never carries audio itself. It gives an **order** and
**metadata**, and points at audio files. The work is to find those audio
files, and for a cue sheet, to play part of a file as one track.

The code is in `src/utils/drop/playlist-files/`: `decode.ts`, `m3u.ts`,
`cue.ts` and `resolve.ts`. The parsers are plain functions that take text and
return data, so they can be tested without a browser.

### Reading the text

- **`.m3u8`:** UTF-8.
- **`.m3u` and `.cue`:** try `new TextDecoder('utf-8', { fatal: true })`.
  When that fails, use `windows-1252`. Cue sheets from CD rippers on Windows
  are often in the Windows code page.
- Strip a byte order mark at the start. Accept `\r\n`, `\n` and `\r` line
  endings.

### M3U and M3U8

**Parsing:**

- `#EXTM3U` at the start is optional.
- `#EXTINF:<seconds>,<artist> - <title>` belongs to the entry on the next
  line. It gives a duration and names to fall back on.
- `#PLAYLIST:` is the playlist's name. Otherwise the name is the file name
  without its extension.
- `#EXTALB:` and `#EXTART:` give the album and artist.
- Other `#` lines are ignored.
- **An entry** is any other line that is not empty. It can be:
  - a relative path,
  - an absolute path (`C:\Music\…` or `/music/…`),
  - a `file://` URL, which is percent-decoded,
  - an `http(s)://` URL, which is skipped (see the non-goals).

  Backslashes become `/` before an entry is resolved.

**Resolving an entry.** Try each way in order and stop at the first that
finds the file:

1. **In the drop:**
   - A relative path is resolved against the playlist file's folder within
     the drop.
   - An absolute path is matched against the dropped files by the **longest
     path suffix**, ignoring case.
2. **In the collection,** when signed in:
   - The longest path suffix against the collection's `track.source.url`
     paths, which are relative to the server's music folder. The suffix must
     have at least two parts, the file and its folder, so a file name such as
     `01.flac` cannot match by chance.
   - Otherwise, the `#EXTINF` artist and title with `getTrackByArtistAndName`.
     The match must be within ±2 s of the `#EXTINF` duration, when the
     playlist gives one.

   A track found in the collection **is** a collection track. It streams
   from the server, like a track clicked in the collection. The player
   handles collection tracks and local tracks one by one (step 7), so a
   playlist can mix the two.

3. **Grant access (Chromium):** when entries are still missing and the
   playlist file came with a handle, a toast offers _Allow access to the
   folder_. Its button is the user gesture that
   `showDirectoryPicker({ startIn: handle })` needs. Then the missing entries
   are resolved against that folder, as in way 1.

**Order and missing entries:**

- The playlist keeps the file's order. It is never sorted.
- Missing entries are left out. A toast says _12 of 14 tracks found_, and the
  _Details_ button lists the missing ones.
- When no entry is found at all, nothing plays and the current playlist does
  not change.

### Cue sheets

**Parsing.** The commands that are read:

- **Album level:** `PERFORMER`, `TITLE`, `CATALOG` and the `REM` comments
  `GENRE`, `DATE`, `DISCID`, `COMMENT`, `REPLAYGAIN_ALBUM_GAIN` and
  `MUSICBRAINZ_ALBUMID`.
- **`FILE "<name>" <type>`:** the audio file. A cue sheet can have several.
  Each track belongs to the last `FILE` above it.
- **`TRACK nn AUDIO`:** a track. Data tracks (`MODE1`, `MODE2`) are skipped.
- **Track level:** `TITLE`, `PERFORMER`, `SONGWRITER`, `ISRC`,
  `REM REPLAYGAIN_TRACK_GAIN`, and `INDEX 00` and `INDEX 01`.
- Times are `mm:ss:ff`, with 75 frames a second.
- Unknown commands are ignored.

**Segments:**

- A track starts at its `INDEX 01`.
- It ends at the next track's `INDEX 01` in the same file. The gap before the
  next track stays with this track, as a CD player plays it.
- The last track in a file ends at the end of the file.
- **Hidden track:** audio before track 1's `INDEX 01` that is longer than
  2 s plays as **track 0**, from the start of the file. A shorter gap is
  silence, and stays out.
  - Its title is the cue sheet's `TITLE` for it, when the ripper wrote one.
    Otherwise it is _Hidden track_.
  - It has the album's metadata, and no title or artist of its own to look
    up. Collection matching and lookups skip it.
  - It is uploaded with the album, and named like any track. With the
    default scheme, that is _00 - Hidden track_.
- A cue sheet with one `FILE` per track gives no segments, only metadata and
  order.

**Finding the `FILE`:**

1. The name, relative to the cue file's folder.
2. Otherwise, the same name with another audio extension. A cue sheet often
   says `.wav` while the rip was later converted to `.flac`.
3. Otherwise, when the folder has exactly one audio file, that file.
4. Otherwise, _Allow access to the folder_ (Chromium), as for an M3U file.

**Metadata:**

- The cue sheet comes first. The audio file's tags fill what it leaves out,
  usually the year, the gains and the art.
- Then come steps 5 and 6: matching against the collection, then lookups,
  per segment track.
- A matched cue track gets the collection's metadata, and still plays its
  segment of the dropped file.

**Embedded cue sheets:** a single FLAC file with a `CUESHEET` comment counts
as a dropped cue sheet that points at itself.

### Segments in the player

`src/components/player/segment.ts`, called from `player.ts`.

**Playing:**

- Set `src` when the file is not already loaded, then
  `currentTime = segment.start + position`.
- **Next track:** when the next segment is in the same file and starts where
  this one ends, do not reload or seek. Keep playing and only change the
  track. Cue tracks stay gapless, as they are on the disc.

**The end of a segment:**

- `timeupdate` fires only about four times a second, which is too coarse to
  stop on time.
- So schedule a timer for `(end − currentTime) / playbackRate`. Schedule it
  again on `play`, `seeking`, `ratechange` and `pause`.
- `timeupdate` is a backup, for when the timer is late.

**Positions are relative to the segment** in:

- the position and the seek bar
- the saved position (`setCurrentTime`)
- the scrobble threshold (half the track or four minutes)
- `navigator.mediaSession.setPositionState`
- _previous_, which restarts the track at `segment.start`

**Collection tracks** have no segment today, so none of this changes how
they play. Once node-mp3stream supports cue sheets, collection tracks can
have segments too, and they use this same code. See
[Cue sheets in node-mp3stream](#cue-sheets-in-node-mp3stream).

### Which order wins

A drop can hold playlist files and audio files together.

- **A playlist file dropped on its own,** not inside a dropped folder, is
  always used.
- **A cue sheet claims its `FILE`s.** Those audio files are not added a
  second time as plain files.
- **A folder with exactly one `.m3u` or `.m3u8` file,** whose entries are all
  in that folder: the M3U order replaces the tag order. Audio files that are
  not in the M3U file are left out.
- **A folder with several M3U files:** they are ignored, and the tag order
  is used. Rips often have one M3U file per disc plus one for the whole album,
  and using all of them would play tracks twice.
- **Several cue sheets in one folder** are used in natural name order. One
  cue sheet per disc is common.

### Tests

- **Parser fixtures:**
  - an EAC cue sheet in `windows-1252`
  - a cue sheet with several `FILE`s, and one that says `.wav` beside a
    `.flac` file
  - a cue sheet with pregaps, one with a hidden track (track 0), and one
    whose gap before track 1 is too short to count as one
  - an M3U file with Windows absolute paths, `file://` URLs and `#EXTINF`
  - an `.m3u8` file with non-ASCII names
- **Resolving:** suffix matching, the two-part minimum, collection fallbacks,
  and the order rules above.
- **Segments:**
  - timer scheduling, and scheduling again after a seek, a rate change and a
    pause
  - gapless moves within a file
  - relative positions and the scrobble threshold

## Phase 2: Upload to the collection

**Status:** built (steps 8–10 and 12), in node-mp3stream 6.2 with spec
6.2.0. Where it differs from below:

- The progress event is `uploads.progress`, sent only to the account that
  uploads. The client shows its own progress, and does not need it.
- The upload right is a new account setting, `pnpm users uploads <name> on`,
  off for everyone at first: node-mp3stream has no admins.
- Tags are written with mutagen, which the scanner reads with, and read
  back to check them. Opus is not accepted: the scanner does not read it.
- The scanner (scanner.py) now splits FLACs with a cue sheet into tracks
  with `start` and `end`, and reads both album artist spellings.
- After an upload the server scans only the folders it changed
  (`scanner.py --only`), not the whole library.
- With ReplayGain on, the client measures albums that miss ReplayGain
  (BS.1770, against -18 LUFS) and sends the gains and peaks as `calculated`;
  the server writes only what a file misses, and a gain with its peak.

This needs node-mp3stream and the OpenAPI spec in [`api-spec/`](../api-spec/),
which is a submodule.

### API

New version, `5.13.0`. The upload endpoints follow the plugin endpoints:
permissions come from the list call, and `404` means the server does not
support uploads.

| Endpoint                                     | Purpose                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/uploads`                           | `{ canUpload, maxFileSize, acceptedTypes, writableTagTypes, cueSheets, uploads: [...] }`. With `canUpload: false`, or a `404`, the client hides every upload action.                                                                                                                                                                                                                              |
| `POST /api/uploads`                          | Creates an upload. The body lists the files: `relativePath`, `size`, `sha256`, the metadata the client resolved with the source of each field, and `replaces` (the collection path) for a replacement. The answer gives an `uploadId`, a `fileId` for each file, and `exists: true` for files the server already has, which are skipped. The server finds those by the hash of the original file. |
| `PUT /api/uploads/{uploadId}/files/{fileId}` | The file's bytes, as `application/octet-stream`, with `Content-Range` so an interrupted upload can resume. `HEAD` on the same path returns the bytes received so far. Files go to a staging folder outside `MUSICPATH`.                                                                                                                                                                           |
| `POST /api/uploads/{uploadId}/commit`        | Writes the tags, moves the staged files into `MUSICPATH` and starts a rescan. `{ dryRun: true }` returns the final paths and the tags that would be written, and changes nothing. The upload dialog and phase 3 use that for their preview.                                                                                                                                                       |
| `DELETE /api/uploads/{uploadId}`             | Cancels the upload and removes what was staged. The server also removes uploads that were never committed, after 24 hours.                                                                                                                                                                                                                                                                        |

The upload API uses raw `PUT` bodies, not multipart: lossless albums are
large, and a raw body can be resumed and streamed straight to disk.

**Server rules:**

- Accounts need the `upload` role. Admins have it. Other accounts get it the
  same way they get any other role.
- Every final path is resolved and checked to stay inside `MUSICPATH`, with
  the same rule as `/api/media`.
- The extension is checked against the file's magic bytes.
- Errors: `413` (file too large), `415` (unsupported type), `409` (the final
  path exists and the server never overwrites), `507` (not enough disk
  space).
- SSE: `upload-progress` events, then the scan progress events that already
  exist. See [SSE.md](SSE.md).

### Replacing a collection file

This is the _Replace in collection_ choice from
[step 10](#10-dropped-file-or-collection-file). It is an upload with
`replaces` set to the collection track's path (`track.source.url`).

**The server checks:**

- that `replaces` resolves inside `MUSICPATH`, and that the file exists;
- that the hash is different. When it is the same, there is nothing to do,
  and the file gets `exists: true`.

**Where the new file goes:**

- The same folder and the same base name as the old file, with the dropped
  file's extension. For example, `03 - Title.mp3` becomes `03 - Title.flac`.
- The naming scheme does not apply. The album stays where it is.

**The old file:**

- It is moved out of `MUSICPATH`, into a `replaced/` folder in the server's
  data folder, so the rescan no longer sees it.
- It is kept for 30 days, then removed.
- It is never overwritten in place, so the rule that the server never
  overwrites still holds.
- Getting it back is a task for the server admin. There is no UI for it.

**Tags on the new file:**

- **From the collection track:** title, artist, album artist, album, year,
  disc, track number and the MusicBrainz ids. So after the rescan, the track
  is in the same album, in the same place.
- **From the dropped file:** track gain and album gain. They describe this
  file's audio, which can be a different master.
- Everything else follows [Writing tags](#writing-tags).

**Art:** the collection's cover file in the folder stays. Art from the drop
is only saved when the folder has no cover.

**The dialog:**

- It lists each replacement with the comparison from step 10: old and new.
- It warns when the collection album has tracks that were not dropped. Those
  tracks keep their old files, so the album ends up with mixed formats.

**After the rescan:** the replaced track matches its collection track again.
The two copies are now the same, so the label and the choice go away.

### Writing tags

Without tags in the files, a rescan sees only the original tags, and the
collection would not have the details the user saw. So the server writes
them.

**Who writes them:** the server, into the **staged copy**, at commit, before
the copy moves into `MUSICPATH`. The server has the files and the disk, and
writing tags in the browser would need a tag writer for every format in the
bundle. The user's own files are never changed.

**The tag writer:** `music-metadata` only reads tags, so node-mp3stream
needs a library that writes them, such as `node-taglib-sharp`. It must cover
ID3v2.4, Vorbis comments and MP4 atoms. After writing, the server reads the
file again with `music-metadata`, to check that what the scan will see is
what was sent.

**What it writes:**

- The metadata the client sent: tags, then cue sheet, then collection, then
  lookups. New uploads are not in the collection, so for them this means tags
  plus lookups. Replacements follow
  [their own rules](#replacing-a-collection-file).
- **Fields:** title, artist, album artist, album, year, disc and disc count,
  track number and track count, genre, and the MusicBrainz release, artist
  and recording ids.
- **Tags that already have a value stay as they are,** the same rule as the
  lookup in step 6. Only empty fields are filled.
- **Art** is saved as a file in the folder (see phase 3), not embedded.

**Which tag format, and which keys:** tags are written the way foobar2000
writes them, which fooyin also reads. So a file looks the same in
foobar2000, in fooyin and after a rescan.

| Field          | `mp3`: ID3v2.4                  | `flac`, `ogg`, `opus`: Vorbis comments | `m4a`, `mp4`: MP4 atoms                          |
| -------------- | ------------------------------- | -------------------------------------- | ------------------------------------------------ |
| album artist   | `TPE2`                          | `ALBUM ARTIST`                         | `aART`                                           |
| track number   | `TRCK` (`3/12`)                 | `TRACKNUMBER`, `TOTALTRACKS`           | `trkn`                                           |
| disc number    | `TPOS` (`1/2`)                  | `DISCNUMBER`, `TOTALDISCS`             | `disk`                                           |
| date           | `TDRC`                          | `DATE`                                 | `©day`                                           |
| MusicBrainz id | `TXXX:MusicBrainz Album Id`, …  | `MUSICBRAINZ_ALBUMID`, …               | `----:com.apple.iTunes:MusicBrainz Album Id`, …  |
| ReplayGain     | `TXXX:REPLAYGAIN_TRACK_GAIN`, … | `REPLAYGAIN_TRACK_GAIN`, …             | `----:com.apple.iTunes:replaygain_track_gain`, … |

Title, artist, album and genre use each format's standard key.

- **Check the keys against foobar2000:** before release, tag a set of files
  in foobar2000 and compare its keys with the server's output. Those files
  become test fixtures.
- **Check that the scan reads them back:** the server's read-back with
  `music-metadata` (see above) catches a key that the scan would miss, such
  as `ALBUM ARTIST` against `ALBUMARTIST`.
- **Reading accepts both spellings,** as foobar2000 does. Both `ALBUM ARTIST`
  and `ALBUMARTIST` count as the album artist, when a dropped file is read
  (step 4) and when the server scans.

`writableTagTypes` lists the formats a server can write, so the client knows
which files will keep their looked-up details.

**Cue sheets:** for an uploaded cue sheet, the server writes the details into
the `.cue` file itself (`TITLE`, `PERFORMER`, `REM DATE`,
`REM MUSICBRAINZ_ALBUMID`). Album-level fields also go into the tags of the
audio file.

**Duplicates:** once tags are written, the stored file no longer has the hash
of the original. So the server keeps the hash of each original file it took
in, and uses it for the `exists` check.

**The upload dialog** shows, for each album, which fields will be added and
where they came from (_from MusicBrainz_, _from Last.fm_), as the `dryRun`
returns them.

### Client

- Regenerate `generated/schema.d.ts` and `manifest.json`;
  `scripts/check-generated.mjs` already checks that they are current. Then
  add `uploads.ts` next to `plugins` in `src/api/node-mp3stream/`.
- **UI:** an _Upload to collection_ action on the playlist and on the
  now-playing page, shown when there are unmatched dropped tracks and
  `canUpload` is true. It opens a dialog with:
  - the files, grouped by album, each with its target path and the tags that
    will be written,
  - the files that will be skipped because the server already has them,
  - progress for each file and in total. While an upload runs, the header's
    progress ring shows it, the way it shows scan progress.
- Compute the hashes in the worker from step 4, while the file is read for
  its tags, so each file is read once.
- **Playlist files:**
  - From an M3U file, only its local tracks that are not in the collection
    are uploaded. The `.m3u` file itself is not.
  - A cue sheet and its audio files are uploaded together, and only when the
    server says `cueSheets: true`. Otherwise the dialog shows why they can't
    be uploaded. See
    [Cue sheets in node-mp3stream](#cue-sheets-in-node-mp3stream).
- **After the commit and the rescan,** the `LibraryService` reloads the
  collection. Then run step 5's matching again on the current dropped
  playlist, so the uploaded tracks become collection tracks: they get their
  album links, and lose the _Not in collection_ label. The current track
  keeps playing.
- **Without phase 3,** the target path is the path as dropped, under an
  `Uploads/` folder that the server chooses.

### Cue sheets in node-mp3stream

Uploading cue sheet albums waits for this. Today the collection has one
track per file. A cue sheet album is one file with many tracks, so the
server has to learn cue sheets first.

**node-mp3stream:**

- The scanner reads `.cue` files and FLAC `CUESHEET` comments. It uses the
  same rules as [Cue sheets](#cue-sheets): decoding, `FILE` lookup, segments
  and track 0.
- For each track, it publishes an entry in `node-music.json` with `start` and
  `end`, in seconds, next to the path of the file.
- The audio file is not published as a track of its own.
- `GET /api/uploads` answers `cueSheets: true` once this is in place.

**`@addasoft/musicdbcore`:** `Track` gets an optional `segment` (`start` and
`end`), read from those entries.

**JSMusicDB:**

- Collection tracks with a segment play through
  [Segments in the player](#segments-in-the-player), which phase 1 already
  has. The stream is the whole file, through `/api/media`, and the player
  seeks inside it.
- Matching (step 5) can now find dropped cue tracks in the collection.

**node-mp3stream does not split files.** A split would need `ffmpeg`, and a
lossy file would be re-encoded.

## Phase 3: Naming scheme

**Status:** built (step 11). The formatter is its own package,
`@addasoft/titleformat`, used by node-mp3stream and by the preview in
Preferences › Library.

### The scheme

The naming scheme is a **foobar2000 title formatting** pattern, the syntax
that foobar2000's _File Operations_ use and that fooyin's scripting follows.
A pattern that works there gives the same path here, and the user does not
have to learn a new syntax.

**Default scheme:**

```text
%album artist%/%album artist% - %album%/%album artist% - %album% - $ifgreater(%totaldiscs%,1,%discnumber%.,)$num(%tracknumber%,2) - %title%
```

The disc number is only added when the album has more than one disc:

- one disc: `Opeth/Opeth - Blackwater Park/Opeth - Blackwater Park - 03 - Bleak.flac`
- two discs: `Opeth/Opeth - Deliverance/Opeth - Deliverance - 2.03 - Master's Apprentices.flac`

A file without a disc count (`TOTALDISCS`, or `TPOS` without `/2`) counts as
one disc, as in foobar2000, so it gets no disc number. Uploads always have a
disc count, because the server writes `TOTALDISCS` (see
[Writing tags](#writing-tags)).

**The syntax that is supported:**

- **`%field%`:** a field. The names are foobar2000's, including:
  - `%album artist%`: the album artist; otherwise the artist, the composer
    or the performer, the same fallback as foobar2000.
  - `%artist%`, `%album%`, `%title%`, `%date%`, `%genre%`
  - `%tracknumber%`, `%totaltracks%`
  - `%discnumber%` (also `%disc%`), `%totaldiscs%`
  - `%codec%`, `%bitrate%`, `%samplerate%`, and any other tag by its name,
    such as `%musicbrainz_albumid%`
- **`[ … ]`:** the section is left out when a field inside it is missing.
  This is foobar2000's rule. So `[%disc%.]` would add the disc number
  whenever the file has a disc tag, also on a single-disc album. That is why
  the default uses `$ifgreater` instead.
- **`$function(…)`:** the functions that make sense in a path:
  - `$num`, `$pad`, `$pad_right`
  - `$if`, `$if2`, `$if3`, `$ifequal`, `$ifgreater`, `$greater`, `$and`,
    `$or`, `$not`
  - `$left`, `$right`, `$cut`, `$trim`, `$replace`, `$lower`, `$upper`,
    `$caps`, `$caps2`
  - `$year`, `$stripprefix`, `$swapprefix`, `$directory`, `$ext`
- **`'…'`:** literal text. Literal `%`, `$`, `[`, `]` and `'` are written
  inside quotes, as in foobar2000.
- **`/` and `\`** written in the pattern make folders.

**The rules of foobar2000's file operations:**

- **The extension** is always added. A pattern cannot change it.
- **A missing field outside `[ … ]`** gives `?`, as in foobar2000. In a path,
  that becomes `_`. The upload dialog warns about every path that has one, so
  nothing lands in a `_` folder by surprise.
- **A `/` or `\` inside a field's value** does not make a folder. It is
  replaced, like other characters a file system does not allow.

**Single-file albums (cue sheets)** have no track fields, so they use a
second pattern. The default is
`%album artist%/%album artist% - %album%/%album artist% - %album%`.

- **Only the folder comes from this pattern.** The audio files keep their
  own names, and so does the `.cue` file, which goes in the same folder. A
  cue sheet can name several files (`… - SideA.flac`, `… - SideB.flac`), and
  one name from the pattern would make them collide.
- So the `FILE` lines stay as they are. They only change where they did not
  name the file that is saved: a ` (2)` for a name that was taken, or another
  extension (`.wav` in the sheet, `.flac` on disk).
- A cue sheet in UTF-16, as EAC writes a "Unicode" one, is read like any
  other.

**One implementation, shared:** the formatter lives in a new package of its
own (for example `@addasoft/titleformat`), which the client and node-mp3stream
both import.
Its tests are fixtures (pattern, fields, expected path) taken from the
results foobar2000 gives.

### Where it lives and who applies it

- **The server stores the scheme** for the whole library, so every client and
  every upload uses the same one. A naming scheme per browser would scatter an
  album across differently named folders.
  - `GET /api/uploads/naming-scheme`
  - `PUT /api/uploads/naming-scheme`, for accounts with the `upload` role.
- **The server applies it at commit,** after writing the tags, to the tags
  as written. The server makes the final names safe:
  - characters that a file system does not allow, which become `_`,
  - Windows' reserved names,
  - trailing dots and spaces,
  - path lengths over the limit.
- **Collisions:** two uploaded files with the same final path get ` (2)`.
  A file that already exists on disk is a `409`. The server never
  overwrites.
- **Art in the folder:** saved as `cover.<ext>` in the album folder. There is
  an option to also save the art found online as `cover.jpg` when the folder
  has no art. It is off by default.

### Client

- Preferences › Library: a _Naming scheme_ field with a live preview,
  rendered from a sample track and from the current dropped tracks, and
  checked as the user types.
  - The preview uses the shared formatter, so it matches what the server
    does.
  - The server's `dryRun` commit is still the authority. The upload dialog
    shows its paths under _Will be saved as_.
  - The field shows an error under the pattern for unknown functions,
    brackets that do not close, and fields that do not exist.

## Steps

1. Drop target, menu items and reading the files. Play local files with tags
   only, and without art (steps 1–4, 7 and 8, without restoring).
2. Collection matching and online lookups (steps 5 and 6).
3. The _Dropped file_ labels and chip, the comparison, and _Use collection
   file_ (step 10).
4. Art in the folder and embedded art (step 9).
5. Restoring a dropped playlist with handles, and the `file_handlers` launch.
6. M3U and M3U8: decoding, parsing, resolving, _Allow access to the folder_,
   and the order rules.
7. Cue sheets: parsing, segments in the player, and embedded cue sheets.
8. API spec 5.13, and the node-mp3stream upload endpoints with tag writing.
9. The upload dialog, and matching again after the rescan.
10. _Replace in collection_: `replaces`, the `replaced/` folder, and its
    dialog.
11. The naming scheme: the shared title formatting package, server endpoints, Preferences UI and `dryRun`
    preview.
12. Cue sheets in node-mp3stream and `musicdbcore`, collection segments in
    JSMusicDB, and then uploading cue sheet albums (`cueSheets: true`).

## Open questions

None at the moment.
