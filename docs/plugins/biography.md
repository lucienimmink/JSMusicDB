# Biography

**Status:** built as a plugin, in the
[jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/biography)
repository, on plugin API 4.7, which added what it needs (see the end of
this page). This page is its design; its README says how it works now.

Adds a button to the artist page and the album page that opens a biography
in a dialog: who the artist is, where they come from, when the album came
out and what it is about. The app shows the music and the art today, but
nothing about the people who made it.

## Where the text comes from

The plugin tries these in order and uses the first that has text:

1. **Last.fm.** `artist.getinfo` answers with `bio.summary` and
   `bio.content`; `album.getinfo` with `wiki.summary` and `wiki.content`. The
   app already calls both to find art (`getMetaInfo()` in
   `src/components/album-art/provider/metainfo.ts`), so the host can share
   that answer. Reading needs the API key, not the session key. The `lang`
   parameter asks for a translation, which Last.fm has for well-known artists
   only; it falls back to English.
2. **Wikipedia.** From the MusicBrainz id of the artist or release group, a
   lookup with `inc=url-rels` gives the Wikidata link. Wikidata's sitelinks
   then give the Wikipedia article in the chosen language, and
   `/api/rest_v1/page/summary/{title}` gives its first paragraphs as plain
   text. This finds more albums than Last.fm, and many more languages. It
   needs no key, but MusicBrainz asks for at most one call a second.

Both texts are licensed under CC BY-SA. The plugin shows where the text comes
from, with a link to the full article, under every biography.

Last.fm's text is HTML, with a "Read more on Last.fm" link at the end. The
plugin keeps the paragraphs and links and removes everything else, with
`host.sanitize`. Last.fm also returns an empty text with only that link for
artists it knows nothing about: the plugin treats that as not found.

### Facts

Next to the text, a line of facts from MusicBrainz, which the plugin already
reads for the Wikipedia link:

- **Artist:** the type (person, group), the area, and the years active or
  born and died, from `type`, `area` and `life-span`. For groups, the members
  with `inc=artist-rels`.
- **Album:** the first release date and the primary type (album, EP, live,
  compilation) of the release group.

Facts that MusicBrainz does not have are left out, not shown as "unknown".

### Matching

- Artists are looked up by MusicBrainz id when the album has one, and by name
  otherwise, with Last.fm's `autocorrect`. A name match on MusicBrainz is only
  used when its score is 100, so the plugin does not show the life story of a
  different artist with the same name.
- Albums are looked up by artist and album name. Edition suffixes such as
  "(Deluxe Edition)" or "[Remastered]" are tried without when the full name
  finds nothing.
- On the album page the plugin uses the album artist, not the track artists,
  so a compilation gets the album's story and no artist biography.

## Showing the biography

The pages themselves do not change: the biography lives in a dialog, so it
never pushes the albums or the track list down, and the pages stay as quick
to scan as they are now.

### The button

- **Artist page:** an info button next to the artist's name in the title,
  from a new `artistActions` extension point.
- **Album page:** an info button with the album's other buttons, next to
  _Play_, from the `albumActions` extension point in the plan.
- **Browse:** the same buttons, next to the artist's name above the
  albums and next to the album's name above the tracks.
- The button has the title _Biography_ on the artist page and _About this
  album_ on the album page, as its tooltip and accessible name.
- It is only there when there is something to show. The lookup starts when
  the page opens; until it finds text, the page has no button. For
  most artists this costs no extra call: the app already asks Last.fm for
  the same artist or album to find the art, and the plugin uses that answer.
  Wikipedia and MusicBrainz are only asked when Last.fm has nothing, or when
  the source setting says so.

### The dialog

The app's own dialog (`AppDialog`), opened by the host, so it looks and
closes like Preferences and the track info: a header bar with the artist or
album name and a close button, and Escape or a click outside to close.
Inside, from top to bottom:

- The facts line in muted text.
- The whole text, which scrolls inside the dialog. No _Read more_: opening
  the dialog was the choice to read it.
- The source and the licence under the text, in small muted text, with a
  link to the full article.

On narrow screens the dialog fills the screen, as the app's other dialogs
do.

### How it should look and behave

- **CSS over JS.** Opening and closing, focus, Escape and the backdrop come
  from `<dialog>` and the app's dialog styles; the plugin only renders the
  content. It uses the app's shared stylesheets and custom properties, so it
  follows light, dark and the accent colour. Text stays at a readable line
  length (`max-inline-size: 70ch`) on wide screens.
- The button appears with the app's usual fade and takes up no room until
  then, so the title and buttons do not shift around while the user reads
  them.
- Links in the text open in a new tab. Links to artists who are in the
  collection could close the dialog and open their page in the app instead:
  a later version.
- The text keeps its language: the dialog sets `lang` on it, so screen
  readers pronounce it right when it falls back to English.

## Cache

Texts and facts are kept in plugin storage, by MusicBrainz id when there is
one and by name otherwise, for 30 days. The dialog shows the cached text at
once and checks for a newer one in the background after that. A "not found"
is kept for a week, then tried again. Offline the button opens the cached
text, and there is no button for what was never fetched.

## Settings

| Key        | Type    | Title                                          | Default       |
| ---------- | ------- | ---------------------------------------------- | ------------- |
| `artist`   | boolean | Biography button on the artist page            | On            |
| `album`    | boolean | Biography button on the album page             | On            |
| `language` | choice  | Language, when there is a translation          | The app's     |
| `source`   | choice  | Look in Last.fm first, Wikipedia first or only | Last.fm first |

## The manifest

```json
{
  "id": "biography",
  "name": "Biography",
  "version": "1.0.0",
  "description": "A button on the artist and album pages that opens their story, from Last.fm and Wikipedia, with facts from MusicBrainz.",
  "author": "Lucien Immink",
  "homepage": "https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/biography",
  "jsmusicdb": "^4.7",
  "entry": "index.js",
  "icon": "info.svg",
  "permissions": [
    "library:read",
    "lastfm:read",
    "musicbrainz:read",
    "network:wikidata",
    "network:wikipedia"
  ],
  "contributes": {
    "artistActions": [
      { "id": "biography", "title": "Biography", "icon": "info.svg" }
    ],
    "albumActions": [
      { "id": "about", "title": "About this album", "icon": "info.svg" }
    ],
    "settings": [
      {
        "type": "boolean",
        "key": "artist",
        "title": "Biography button on the artist page",
        "default": true
      },
      {
        "type": "boolean",
        "key": "album",
        "title": "Biography button on the album page",
        "default": true
      },
      {
        "type": "choice",
        "key": "language",
        "title": "Language",
        "subtitle": "When there is a translation; otherwise English",
        "options": [
          "The app's language",
          "English",
          "Deutsch",
          "Español",
          "Français",
          "Italiano",
          "日本語",
          "Nederlands",
          "Polski",
          "Português",
          "Русский",
          "Svenska"
        ],
        "default": "The app's language"
      },
      {
        "type": "choice",
        "key": "source",
        "title": "Where to look first",
        "options": [
          "Last.fm first",
          "Wikipedia first",
          "Only Last.fm",
          "Only Wikipedia"
        ],
        "default": "Last.fm first"
      }
    ]
  }
}
```

## What the host API needed

All added in plugin API 4.7.0.

- **An `artistActions` extension point**, next to `albumActions` from the
  plan. Each action gets the page's subject as a plain object: the artist's
  name and MusicBrainz id, or the album's name, album artist, year and
  MusicBrainz id. The host tells the plugin when the page shows another
  artist or album, and aborts the previous signal, so a slow answer for the
  last artist never adds a button for the next one.
- **Showing and hiding an action**, so the button is only there when there
  is a biography. The [lyrics](lyrics.md) plugin needs the same.
- **A dialog from the host**: `host.dialog.open({ title, render })`, which
  opens the app's `AppDialog` with the plugin's content in it, and closes it
  when the plugin is disabled or the page changes. The plugin does not build
  a dialog of its own, so every plugin dialog looks and behaves like the
  app's.
- **The MusicBrainz ids** that the library already has (`mbid` on albums),
  in those payloads, so the plugin can skip the name search.
- **Last.fm reads through the host**: `host.lastfm.get(method, params)`, as
  the [listening history](history.md) plugin asks for. Here it also lets the
  host hand over the `artist.getinfo` and `album.getinfo` answers it already
  fetched for the art, instead of the plugin asking Last.fm a second time.
- **MusicBrainz reads through the host**, for the same reason: the app
  already limits and retries its MusicBrainz calls (`fetchMusicBrainzArtist()`
  in `metainfo.ts`), and two callers each keeping to one call a second would
  together go over it. A `host.musicbrainz.get(path, params)` behind the same
  queue avoids that.
- **The app's language**, for the `app` choice, and a `language-change`
  event if the app ever gets one.
- **A `choice` settings row**, which listening history needs too.
- **HTML sanitizing**: `host.sanitize(html)`.
