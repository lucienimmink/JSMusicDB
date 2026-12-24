# Drop art on an album or artist

Status: plan, nothing built. Covers the API spec
(node-mp3stream-openapi-spec), node-mp3stream and JSMusicDB. art-downloader,
the scanner and MusicDBCore don't change.

## Why

The art of an album or artist is whatever the server has or a web service
finds. When that is the wrong edition, a blurry scan or nothing at all, there
is no way to correct it in the app. Dropping an image on the album or artist
should make it the new art, on every device.

Today an image counts only next to dropped music, as its cover. An image on
its own gives _Nothing to play_.

## Decisions

| Question            | Decision                                                                                                                                                                    |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Who sees it         | **Everyone on the server**, on every device. Art belongs to the collection, not to one browser.                                                                             |
| Who may do it       | **Accounts that may upload** (`canUpload`). For others an image works as it does today.                                                                                     |
| What counts         | **One image and nothing else**, dropped on an album or artist. Anything with music in it plays, as it does now, wherever it lands.                                          |
| Where it can land   | Album and artist cards and rows, the album page (all of it) and the artist page (all of it).                                                                                |
| Without a mouse     | _Change Cover…_ on the album page and _Change Photo…_ on the artist page open a file picker. Phones can't drop, and neither can a keyboard.                                 |
| Asking first        | **No dialog: a toast with _Undo_.** The old art is kept, so nothing is lost.                                                                                                |
| Going back later    | _Restore Original_, next to _Change Cover…_, while an album or artist has art of its own.                                                                                   |
| What it wins from   | **Everything**: the server's cache and every web service.                                                                                                                   |
| Where it is kept    | **Apart from the artwork cache**, in a folder of its own on the server. The cache stays as art-downloader made it, so _Restore Original_ only has to remove the new art.    |
| The music folder    | **Not touched**: no `cover.jpg` is written and no tags are changed. Other players keep showing the old cover.                                                               |
| What it is filed by | **The key in the collection file**, which every album and artist has, with or without a MusicBrainz ID.                                                                     |
| Formats             | JPEG, PNG and WebP go as they are, up to 5 MB. Anything else the browser can show (AVIF, for one), and anything larger or over 2000 pixels, is made a JPEG of 2000 at most. |
| Cropping            | **None.** Covers fill the square from the middle and artist photos centre on the face, as all art does now.                                                                 |
| Versions            | Spec **8.7.0** (additive), node-mp3stream **8.3.0**, JSMusicDB next minor. With an older server the app offers none of this.                                                |

## Why not the route that is there

`POST /image` already stores an image in the artwork cache, and the app doesn't
use it. It doesn't fit:

- **It may not show.** The file is named by its own extension. A PNG goes next
  to the JPEG that is there, and `GET /image` answers with whichever the
  folder lists first.
- **It may show the old one for a year.** With the same extension the address
  stays the same, and art is served as `immutable`. Browsers and Cloudinary
  both keep the image they have for that address.
- **The old art is gone**, so there is no Undo.
- **Every signed-in account may use it**, for any file name. It can therefore
  overwrite any art in the cache. Whatever happens with this plan, it should
  ask for `canUpload` too: see the open questions.

## How it works

```
drop on an album ─▶ PUT /api/art/albums/{key} ─▶ kept as art/<key>-<hash>.jpg
                                                  └─ SSE art.changed ─▶ every window shows it
start of the app ─▶ GET /api/art ─▶ which albums and artists have art of their own
```

1. The file name holds a hash of the image. New art therefore has a new
   address, and no cache has to be cleared: not the browser's, Cloudinary's or
   a TV's.
2. The app gets the list of chosen art when it starts and keeps a copy, so the
   right art shows at once the next time. `<album-art>` looks in that list
   first, and goes on as it does today when there is nothing in it.
3. The art found earlier stays in the browser's own store. After _Restore
   Original_ it is back without looking it up again.

## The spec (8.7.0)

- `GET /api/art`: `{ albums: { [key]: url }, artists: { [key]: url } }`, only
  the chosen ones. For every signed-in account. Addresses are relative to the
  server, as those of `GET /image`. A server without it answers `404`.
- `PUT /api/art/albums/{key}` and `PUT /api/art/artists/{key}`: the image as a
  raw body, JPEG, PNG or WebP, at most 5 MB. Answers `{ url }`. `403` without
  `canUpload`, `404` for a key the collection doesn't have, `413` and `415` as
  `POST /image`.
- `DELETE` on the same addresses: back to the original.
- SSE `art.changed`, to every account: `{ type: album | artist, key, url }`,
  with `url: null` after a `DELETE`.
- `GET /image?mbid=…` answers with the chosen art when there is any.

## node-mp3stream

| Module                    | What it does                                                                                                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/library/artwork.ts`  | A store for chosen art in `public/data/art/{albums,artists}/`, with the checks on type and size that are there. Art that is replaced or removed is kept for 30 days, as replaced music is, for _Undo_. |
| `src/routes/artwork.ts`   | The routes above.                                                                                                                                                                                      |
| `src/playback/service.ts` | `albumArtUrl` looks at the chosen art first, so a TV or speaker shows it too.                                                                                                                          |

`public/data/art/` is served without signing in, like the artwork cache:
Cloudinary and devices on the network have to reach it. It belongs in the
server's backups, as it can't be downloaded again.

## JSMusicDB

### Dropping

- While one image is dragged, the album or artist under the pointer lights up
  with _New cover_ or _New photo_. The full-window _Drop to play_ stays away.
  With nothing suitable under the pointer it says _Drop it on an album or
  artist_.
- A browser that doesn't tell the type during the drag shows _Drop to play_ as
  now. The drop itself still does the right thing.
- `DropZone` takes every drop before the page does. It finds the album or
  artist in the event's `composedPath()`: cards, rows and the two pages say
  which one they are. No component gets drop code of its own.
- The new art shows at once, before the server has it. If the server refuses
  it, the old art comes back and a toast says why.
- The toast: _New cover for “The Source”_, with _Undo_. When there was chosen
  art before, Undo sends that image again; otherwise it restores the original.
- A new cover crossfades in 0.2s, as pages do.

### Showing it

- `ArtService` holds the list, listens for `art.changed` and reads the list
  again when the event stream reconnects.
- `<album-art>` asks it first. Some places know only names, such as recently
  played tracks, so the service also finds an album or artist by name, through
  the collection.
- The same goes for everything that uses the art outside `<album-art>`: the
  lock screen, the accent colour, the page's backdrop and the art sent to a
  device (`artUrlForDevice`).
- _Clear the album art cache_ leaves chosen art alone: it is on the server.

## Steps

Each step works on its own and can be released.

1. **Spec 8.7.0**, and the generated types in both repositories.
2. **node-mp3stream**: the store, the routes, the event and the art for
   devices. Tests: a second image wins, `DELETE` restores, `403`, a wrong key,
   and a file that isn't the image it says it is.
3. **JSMusicDB, showing**: `ArtService` and `<album-art>`. Art put on the
   server by hand (`curl`) shows everywhere, also in a second window.
4. **JSMusicDB, changing**: _Change Cover…_, _Change Photo…_, _Restore
   Original_ and the toast. This works on phones too.
5. **JSMusicDB, dropping** on the pages, cards and rows.
6. **Docs**: changelog, `SSE.md`, `PLUGINS.md` (plugins that show
   `<album-art>` get it for free), the style guide's part on dropping, and the
   website.

## To try first

- Which browsers tell the number and type of the files during a drag. If
  Safari doesn't, the highlight is missing there and only the drop works.
- Dragging an image straight from a web page. Chromium may offer it as a file;
  when it does, it works without extra code.

## Limits

- The key comes from the names in the tags. Rename an album or artist there
  and its chosen art no longer belongs to it. The image stays on the server;
  drop it again.
- Editions with the same album artist and title share a key, and so their art.

## Not in this plan

- Dropping on Now playing or the player bar.
- Several images at once, matched to albums by file name.
- Searching the web for other covers from within the app.

## Open questions

1. **May every account that uploads change art for everyone?** The plan says
   yes, as those accounts can replace music files already. The alternative is
   a right of its own, as for plugins.
2. **Should the cover also go into the album's folder as `cover.jpg`?** The
   plan says no: other players would show it too, but it changes the music
   folder, and Undo has to put the old file back.
3. **Close `POST /image` for accounts that may not upload?** The plan
   recommends it. It is a small change for safety, but scripts that sign in
   with an ordinary account and use it would stop working.
