# Column Browser Plan

## Goal

Add a second way to browse the library: a column browser, as in classic
desktop music players. It has no letter bar. Three columns sit side by side,
with the current playlist underneath:

```text
┌──────────────┬──────────────────────┬──────────────────────────┐
│ Artists      │ Albums               │ Tracks                   │
│              │                      │                          │
│ ABBA         │ [art] Arrival   1976 │ 1  When I Kissed the …   │
│ AC/DC      ▸ │ [art] Voulez-   1979 │ 2  Dancing Queen    ▶    │
│ Adele        │       Vous           │ 3  My Love, My Life      │
│ …            │ …                    │ …                        │
├──────────────┴──────────────────────┴──────────────────────────┤
│ Current playlist                                               │
│ ▶ ABBA • Arrival                                               │
│   1  When I Kissed the Teacher                                 │
│   2  Dancing Queen  (playing)                                  │
└────────────────────────────────────────────────────────────────┘
```

1. At the start, the first column lists every artist. The other two are empty.
2. Selecting an artist fills the second column with that artist's albums,
   each with its album art and year.
3. Selecting an album fills the third column with that album's tracks.
4. Selecting a track starts playing it.
5. The current playlist is shown below the columns. Selecting another artist
   or album does not change it; only playing a track does.

The request mentioned "letters, artists, albums" as the three columns, but
described artists, albums and tracks. This plan follows the description:
**artists | albums | tracks**. Letters can still help you jump through a long
artist list; see [Jumping in the artist list](#jumping-in-the-artist-list).

## Non-goals

- Replacing the current views. The letter bar, the Letters, Artists, Albums
  and Years pages and the album page stay. The column browser is an
  alternative you can choose.
- Editing playlists from the browser. Queueing an album or track is a possible
  later step, not part of the first version.
- A Years column or genre filters.

## Constraints

- **CSS over JS.** Layout, column widths, responsive behaviour, selection
  styling and scroll snapping are CSS: grid, container queries,
  `:has()`, `scroll-snap` and `:focus-visible`. JavaScript only holds the
  selection and renders the lists.
- **Reuse what exists.** Library data comes from `musicdb`, rows reuse
  `artist-in-list`, `album-art` and `track-in-list`, playback goes through
  `setCurrentPlaylist()` and `PlayerService.startCurrentPlaylist()`, and the
  playlist reuses the current-playlist rendering from `playlists-view.ts`.
- **Long lists stay fast.** Libraries can have thousands of artists. The
  artist column uses `@lit-labs/virtualizer` like the Artists page.
- **No new libraries.**

## Where it lives

- A new route, `/browse`, with a _Browse_ entry in the side menu.
- The selection is part of the URL, so the back button, reloads and shared
  links work:
  - `/browse`: nothing selected
  - `/browse/:artist`: an artist selected
  - `/browse/:artist/:album`: an artist and an album selected

  These use the same artist and album keys as the existing
  `/letter/:letter/artist/:artist/album/:album` routes, without the letter.
  Changing the selection replaces the URL with `history.replaceState` for
  albums and pushes a new entry for artists, so _Back_ steps through artists,
  not every click.

- The `<letter-nav>` bar is hidden on `/browse`. `LitMusicdb` already works
  out the letter from the route. It renders `<letter-nav>` only when the
  route needs it, and a class on the outlet lets CSS give the browser the
  full width.
- **A setting, "Browse with columns"**, under Settings › Appearance. When it
  is on, the side menu's _Artists_ entry opens `/browse` instead of
  `/artists`, and `/` can open it too if you prefer. When it is off, _Browse_
  is still in the menu. The setting is stored like the others, through
  `SettingsService`.

## Components

```text
browse-view                  route component, owns the selection
├── browse-artists           column 1: virtualized artist list
├── browse-albums            column 2: albums of the selected artist
├── browse-tracks            column 3: tracks of the selected album
└── browse-playlist          current playlist, independent of the selection
```

### `browse-view`

- Properties from the route: `artist` and `album` keys.
- Looks up the artist and album with a `@lit/task` on `musicdb`, and runs it
  again on the library `refresh` event, like the Artists and Album pages.
- Passes the selected artist to `browse-albums` and the selected album to
  `browse-tracks`.
- Handles `select` events from the columns by navigating to the matching URL,
  so the URL stays the single source of truth for the selection.
- Shows a short hint in an empty column ("Choose an artist", "Choose an
  album"), styled with `:empty`-style CSS where it can be.

### `browse-artists`

- Every artist, sorted by `sortName` like the Artists page.
- Virtualized with `lit-virtualizer`. The selected artist is scrolled into
  view when the page opens from a URL.
- Each row shows the artist's name and album count.

### `browse-albums`

- The selected artist's albums from `artist.sortAndReturnAlbumsBy('year',
'asc')`, as on the artist page.
- Each row shows small album art (`album-art` with a small `dimension`), the
  album name and the year. A year of 0 is left out, as elsewhere.
- Not virtualized: one artist rarely has more than a few dozen albums.

### `browse-tracks`

- The selected album's tracks, sorted the same way as the album page. Move the
  album page's `_sort` into a shared helper first, so both use the same order.
- Rows reuse `track-in-list`, so the playing track, paused state, disc
  headings and the track info dialog work as they do on the album page.
- Listens to the player's `track-update` events to mark the playing track,
  like the album page does.

### `browse-playlist`

- The current playlist, rendered with the same view code as
  `/playlists/current` (`renderPlaylists` / `renderTrackInList`).
- Reads the playlist with `getCurrentPlaylist()`, and reads it again on the
  player's `track-change` and `playlist-loaded` events. It never reads the
  browser's selection, so choosing another artist or album leaves it alone.
- Follows the playing track, scrolling it into view when it changes, unless
  you are scrolling the playlist yourself.
- Selecting a track in the playlist plays from there, like on the Playlists
  page.

## Playing a track

Selecting a track in the third column plays the album, starting at that track,
exactly like clicking a track on the album page: `setCurrentPlaylist()` with
`type: 'album'`, the album's tracks and the index of the chosen track, then
`setCurrentTime(0)` and `startCurrentPlaylist()`.

Move that logic out of `album.ts` into a shared `playAlbum(album, track?)` in
`utils/player.ts`, so the album page and the browser cannot drift apart.

This is the moment the current playlist changes, and `browse-playlist` updates
through the player events. See [Open questions](#open-questions) for playing
only the selected track instead.

## Selection and keyboard

Each column is a listbox:

- `role="listbox"` on the column and `role="option"` with `aria-selected` on
  each row, with a visible heading as its label.
- One tab stop per column (roving `tabindex`). Arrow up and down move within a
  column, Home and End jump to the ends, and typing a few letters jumps to the
  first matching artist or album.
- Arrow right or Enter on an artist or album moves focus to the next column.
  Arrow left goes back.
- Enter or a double click on a track plays it. A single click selects and
  plays, to match the request; a double click is not needed with a mouse.
- Selection styling is CSS: `[aria-selected='true']` uses the accent colour,
  and `:focus-visible` shows the keyboard focus.

### Jumping in the artist list

Without the letter bar, long artist lists need another way to jump:

- type-to-find in the artist column, as above, and
- the existing jump list, which the Artists page opens from its sticky letter
  headers, reused in the artist column. It shows the letters only when asked
  for, so the browser keeps its clean, letter-bar-free look.

## Layout

All layout is CSS, in a new `styles/browse.ts`:

- `browse-view` is a grid: three columns on top, the playlist below.
  `grid-template-rows: minmax(0, 3fr) minmax(0, 2fr)` makes the columns and
  the playlist share the height of the outlet, each scrolling on its own.
- Column widths: `grid-template-columns: minmax(12rem, 1fr) minmax(16rem,
1.25fr) minmax(18rem, 1.5fr)`.
- A drag handle between the columns and the playlist to change the split is a
  possible later step. Start without it.
- Columns use the app's boxed-list and panel styles and its CSS custom
  properties, so they follow light, dark and the accent colour.

### Narrow screens

Three columns do not fit on a phone. With a container query on the browser:

- Below about 48rem, the columns sit side by side in a horizontal
  `scroll-snap` row, each as wide as the screen. Selecting an artist scrolls
  to the albums column, and selecting an album to the tracks column, with
  `scrollIntoView({ behavior: 'smooth', inline: 'start' })`: the one line of
  JavaScript layout needs.
- The browser's column headings show where you are, with a back button that
  scrolls one column back.
- The playlist becomes a collapsible panel at the bottom, closed by default,
  so the columns get the screen.

## Behaviour details

- **Library refresh.** When the collection is refreshed, the selection is kept
  if the artist and album still exist. Otherwise the browser goes back to the
  nearest level that does.
- **Following the playing track.** The existing "Show the album of the playing
  track" setting navigates to the album page when the track changes. On
  `/browse` it selects the playing track's artist and album in the columns
  instead, so you stay in the browser.
- **Album page links.** The album name in the third column's heading links to
  the full album page, for its large art and details.
- **View transitions.** Changing the selection updates the columns in place,
  without a page view transition. Opening `/browse` itself uses the normal
  transition.

## Tests

- Unit tests for the shared `playAlbum()` and the shared track sort, moved out
  of `album.ts`.
- Component tests with happy-dom, like the existing ones:
  - selecting an artist fills the albums column, and the tracks column stays
    empty
  - selecting an album fills the tracks column
  - selecting a track plays the album from that track
  - selecting another artist or album does not change the playlist
  - the selection follows the URL, including the back button
  - arrow keys move the selection and focus between columns
- A screenshot for the README and website: add `browse` to
  `scripts/screenshots.mjs`, with an artist and album selected and music
  playing.

## Phases

1. **Shared helpers.** Move the track sort and `playAlbum()` out of
   `album.ts`, with tests. No visible change.
2. **Route and layout.** Add `/browse`, the side menu entry, the grid and
   hiding the letter bar, with the three columns rendering static data.
3. **Columns.** Artists (virtualized), albums with art and year, tracks
   with playback, and the selection in the URL.
4. **Playlist.** `browse-playlist`, reusing the current-playlist view and
   following the player events.
5. **Keyboard and accessibility.** The listbox pattern, focus between
   columns, type-to-find and the jump list.
6. **Narrow screens.** The snapping columns and the collapsible playlist.
7. **Setting and polish.** "Browse with columns", following the playing
   track, the screenshot, the README and the changelog.

## Risks

- **Height.** The browser needs a fixed height so the columns and the
  playlist scroll on their own, unlike the other pages, which scroll the
  whole window. The sticky header, the player bar and view transitions
  assume the window scrolls. Check this early, in phase 2.
- **Virtualizer inside a grid cell.** `lit-virtualizer` needs a sized scroll
  container. Give the column a definite height through the grid and use it as
  the virtualizer's scroller.
- **Large albums.** Compilations with hundreds of tracks may need the track
  column virtualized too. Measure before adding it.
- **Two ways to browse.** Every later change to browsing has to work in both
  views. Sharing the row components and helpers keeps that cheap.

## Open questions

- Were the columns meant to be artists, albums and tracks (as described), or
  should there be a letters column as well?
- Should selecting a track play the whole album from that track (as planned,
  like the album page), or play only that track?
- Should _Browse_ replace the Artists entry when the setting is on, or always
  be a separate menu entry?
- Should the albums column show album artists or track artists for
  compilations, as the Artists page does today?
- Is a draggable split between the columns and the playlist wanted from the
  start?
