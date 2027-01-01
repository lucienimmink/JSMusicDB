# JSMusicDB style guide

How JSMusicDB looks, moves and reads, and how to build new screens that fit.
The app follows GNOME's [libadwaita](https://gnome.pages.gitlab.gnome.org/libadwaita/)
and its [Human Interface Guidelines](https://developer.gnome.org/hig/): when
this guide says nothing about something, do what libadwaita does.

The values live in code, not here. Colours, shadows and other shared tokens
are in [`src/styles/base.css`](../src/styles/base.css), and the shared component
styles in [`src/styles/`](../src/styles/). Use the custom properties; don't
copy their values into a component.

## Principles

- **Content first.** Album art and music are the colour on the page. The rest
  of the app stays neutral, so it never competes with the art.
- **Calm.** Flat surfaces, soft shadows, few lines. Group with space, cards and
  colour, not with borders.
- **One accent.** The accent colour marks what is selected, playing or about to
  happen. It follows the album art, so never pick a fixed colour for meaning.
- **Only what works here.** Hide what does nothing on the current screen,
  rather than showing it disabled. A setting for a feature that needs a wide
  window is not shown on a phone.
- **Everyone can use it.** Every control works with the keyboard, shows where
  the focus is, and stays readable in high contrast mode.

## Colour

### Surfaces

| Token            | Light     | Dark      | Use                                                     |
| ---------------- | --------- | --------- | ------------------------------------------------------- |
| `--background`   | `#fafafb` | `#222226` | The window: page backgrounds.                           |
| `--background2`  | `#ebebed` | `#2e2e32` | Recessed areas inside a page.                           |
| `--background3`  | `#ffffff` | `#36363a` | Cards and boxed lists.                                  |
| `--headerbar-bg` | `#ffffff` | `#2e2e32` | Header bar, letter bar and other top and bottom bars.   |
| `--sidebar-bg`   | `#ebebed` | `#2e2e32` | The playlists sidebar and the column browser's headers. |

Each surface has a matching shade for the edge where it meets the page:
`--headerbar-shade` (with `--headerbar-soft-shade` for its shadow) and
`--sidebar-shade`. Use `--border-colour` only for hairlines between rows.

For a see-through version of a surface, use the `-seethrough` variants
(`--sidebar-bg-seethrough`, `--background-seethrough`), which are the
surface at 90%. The top bars are always solid.

### Text

- `--text-color` for all text. Don't use pure black or white.
- Secondary text is dimmed with opacity, not a grey: the `muted` class or
  `opacity: var(--dim-opacity)` (0.7). It then stays right on any surface and
  in both themes.
- Text on the accent colour uses `--letter-color`.

### Accent

- `--primary` is the accent. With _Dynamic accent colour_ on, it comes from the
  album art of the playing album, or the selected one in the column browser;
  otherwise it is libadwaita blue (`#1a5fb4` light, `#78aeed` dark). From the
  art it takes the strongest hue, so a colour that is on it. Its lightness is
  clamped per theme so text on it stays readable.
- Use it for: the current item in a bar (the letter you are on), links, the
  playing position, switches that are on, suggested buttons and focus rings.
- Don't use it for large areas or decoration. For a tinted background, such as
  the playing track's row, use `--primary-subtle`.
- `--error-bg` and `--error-color` are for errors and destructive actions
  only. A loved track's heart uses `--loved-track-color`.

### State layers

Hover and press darken or lighten whatever is underneath, mixed from the
element's own text colour, so they work on every surface:

| Token                | Use                                            |
| -------------------- | ---------------------------------------------- |
| `--hover-bg`         | A flat button or row under the pointer.        |
| `--active-bg`        | A flat button or row being pressed.            |
| `--button-bg`        | A raised button, or a selected item in a list. |
| `--button-hover-bg`  | That button or item under the pointer.         |
| `--button-active-bg` | That button or item being pressed.             |

A selected item in a navigation list (the playlists sidebar, the browser's columns)
is neutral: `--button-bg` and bold text, not the accent, as libadwaita's
`.navigation-sidebar` does.

## Shape and depth

- **Corners:** `--radius-small` (6px) for buttons, rows and small art;
  `--radius-medium` (9px) for medium art and popovers; `--radius-large` (12px)
  for cards, boxed lists, dialogs and large art. Pills and switches are fully
  round.
- **Shadows are always dark**, never a light ring or glow. Use
  `--card-shadow` for cards and boxed lists and `--dialog-shadow` for dialogs
  and anything floating above the page. Bars get their shade line and
  `--headerbar-soft-shade`.
- **Lines:** a hairline (`1px solid var(--border-colour)`) only separates rows
  inside a list, and a bar's shade separates it from the page. Headings have
  no line under them.

## Layout

### The window

```
┌─────────────────────────────────────────────┐
│ ‹      Home Artists Albums Playlists   🔍 ☰ │  header bar, or the search
│ Letter bar (wide screens, a setting)        │  bar over it; one unit,
│                                             │  shade under the last one
├─────────────────────────────────────────────┤
│  Page                                       │
│  ╭ Player (while something plays) ───────╮  │  floats over the page
│  ╰───────────────────────────────────────╯  │
├─────────────────────────────────────────────┤
│ View switcher bar (phones)                  │  bottom bar
└─────────────────────────────────────────────┘
```

The window follows libadwaita's AdwViewStack with an AdwViewSwitcher, and
AdwNavigationView for the pages opened from a view, as the GNOME HIG
describes.

- **The views** are Home, Artists, Albums and Playlists, listed once in
  [`views.ts`](../src/utils/views.ts) with their route. Each tab goes back
  to the page its view was left on. With Browse with columns on, wide
  screens (from 1024px) have a Browse tab, the column browser, in place
  of Artists and Albums; narrower ones keep those two. There, a link to an
  artist or album opens it in the column browser. Albums has a secondary menu
  (`view-more-symbolic`) at the end of the header bar for grouping by name
  or by year; no other view has one.
- **The view switcher** sits in the centre of the header bar on wide
  screens: icon and label side by side from 768px, icon above a small
  label below that. The current view has the neutral selected look. On
  phones (below 576px) the header bar shows the view's title instead, and
  the switcher is a bar at the bottom, under the player, on every page.
- **Pushed pages** (an artist, an album, a letter, search results, Now
  playing) add a back button (`go-previous-symbolic`) at the start of the
  header bar. On wide screens the switcher stays in the centre, with the
  view the page was opened from marked, and the page shows its own title
  (`page-title.ts`, or the album's own heading). On phones the header bar
  has the page's title, with a dimmed subtitle where it helps (a skin says where
  they stand: `--window-title-align`, `--window-subtitle`), and the switcher
  bar stays at the bottom. The back button, Alt+Left and the browser's
  Back go up one page.
- **Back and dialogs:** while a dialog is open, Back leaves its sub-page, or
  closes it; the page behind it stays. The playlist sheet on Now playing
  does the same. Tabs, as in Preferences, are not steps
  to go back through. Open a dialog with `AppDialog`, or `showModalDialog()`
  from [`open-layers.ts`](../src/utils/open-layers.ts).
- **The header bar** has the search button (`system-search-symbolic`) and
  the main menu at the end of every page.
- **Work in the background**, such as the server scanning the collection or the
  app preparing all album art, shows as GNOME Files shows a running operation:
  a flat button at the start of the header bar, after the back button, with an
  18px progress ring in the accent colour (a spinner while the amount is
  unknown). It opens a popover with what is going on and a progress bar, and
  goes away when the work is done. It never adds a bar or moves the other
  buttons: the start is empty on a view's own page, so it has room there.
- **The search bar** slides down over the header bar, in its place and in
  its colour, with an entry at most 30rem wide and a close button; it never
  adds a second bar. The search button or Ctrl+F opens it; typing alone
  does not. Results follow as you type. Once the focus leaves
  the entry (Enter moves it to the first result) the bar slides away and
  the results stay, a page with "Search" and the query as its title.
  They are in a card per kind, artists, albums and tracks, with the rows of
  the lists they come from, and at most 100 of each ("100 of 554").
  Escape or the close button closes the search and goes back to where it
  started.
- **The main menu** (`open-menu-symbolic`, "Main menu") holds the app-wide
  items only, in sections: the style switcher (a
  [toggle group](#toggle-groups) with a computer, a sun and a moon: follow
  the system, light and dark), "Restart to update" while an update waits,
  the Preferences pages (Accounts, Playback, Appearance, Library) under a
  section label, then Keyboard Shortcuts and About JSMusicDB. Each opens a
  dialog, never a page; it is not for moving between views. An update
  waiting is marked on its button. Shortcuts show dimmed at the end of
  their item.
- **Top bars** stack into one unit in the header bar's colour. Only the lowest
  bar casts the shade: the letter bar when it shows, otherwise the search
  bar while it is open, otherwise the header bar.
  A new bar under the header follows the same rule.
- **The player** floats (a skin without frosted glass has it as a bar along
  the bottom, from edge to edge): a card 16px (`--player-gap`) clear of the
  window's edges, 8px on phones, where it sits above the view switcher
  bar. It is at most 75rem wide, with
  `--radius-large` corners, a hairline edge and the popover shade. It is
  frosted glass: the page shows through, blurred, and scrolls on beneath
  it. The album art takes the card's full height at its start: 75px, and
  96px from 768px (`--player-art`). The progress bar runs along the top of
  the rest, from the art's edge to the card's end, cut along its rounded
  corner. On hover it grows down into the card, never out of it, and the
  time under the pointer shows above it, as on every progress bar.
  A skin can have it as a slider, there and on Now playing (`--seek`): then
  it keeps its height, and its handle, on the card's edge, stays clear of the
  art and of the corner, while the bar still starts at the art. The styles
  are shared, in [`seekbar.ts`](../src/styles/seekbar.ts). What has loaded
  shows as a lighter part (`--seek-buffered`), for music that plays in
  this browser or on a DAC player.
- **Pages use the full height** of the window. The player floats over
  them, so a page leaves room at its end (`--player-height`, part of
  `--app-bottom`) for its last row to scroll clear; it never shortens
  itself to stop above the player. The column browser runs to the bottom
  of the window, and its playlist leaves that room.
- **Full-screen views** such as Now playing go edge to edge below the
  header bar, which stays solid with its shade, as on every page. On phones
  Now playing goes over the view switcher bar too, while music plays.

Pages that scroll set their sticky headings (a skin can let them scroll along:
`--sticky-headings`, and _Headings in lists_ in Preferences goes over that) below `--app-top`, the height of
the bars above them, and keep `--app-bottom` free at the end: the player
and, on phones, the view switcher bar.

### Screen sizes

| Name | From   | What changes                                                 |
| ---- | ------ | ------------------------------------------------------------ |
| sm   | 0      | Phone: one column, the view switcher as a bar at the bottom. |
| md   | 576px  | Larger phone or small tablet.                                |
| lg   | 768px  | Tablet: the visualisation on the now playing screen.         |
| xl   | 1024px | Desktop: the letter bar (a setting), the column browser.     |
| xxl  | 1400px | Wide desktop.                                                |

Use these breakpoints, written as `min-width` queries, and the helpers in
[`responsive.ts`](../src/styles/responsive.ts) (`sm-only`, `md-up`, `lg-up`). Design for the phone first, then add.

### Spacing

Space comes in steps of a quarter rem: 0.25, 0.5, 0.75, 1, 1.5 and 2rem. Rows
inside a list have 0.75rem between their parts; groups and cards on a page
have 1.5rem between them.

## Typography

- **Font:** Adwaita Sans, falling back to Cantarell and the system font. Don't
  set another font.
- **Sizes:** body text 1rem. Secondary text 0.875rem (`small`). Section
  headings 1.25rem bold; a skin can give those in lists another look
  (`--heading-*`, see `list-heading.ts`). Page and album titles 1.5rem extra bold (800).
- **Phones** (below 576px) fit more of a long name: the rows of lists are
  0.9375rem with 0.75rem at their sides, and the player's track title and
  artist are 1.0625rem and 0.9375rem.
- **Weights:** 400 for text, 700 for headings, row titles that are selected and
  buttons, 800 for page titles.
- **Numbers** that line up (durations, track numbers, counts) use
  `font-variant-numeric: tabular-nums`.
- Long names are cut off with an ellipsis on one line in lists and bars, and
  wrap in headings and detail views.

## Components

Reuse the shared styles before writing new ones.

### Boxed lists and rows

[`boxed-list.ts`](../src/styles/boxed-list.ts): a card of rows with hairlines
between them, like libadwaita's boxed list. Settings and other forms are built
from it:

- `.row`: a title, an optional subtitle and a control at the end. As a
  `<label>` around a switch, select or number field, the whole row is
  clickable.
- `.entry-row`: a text field whose label moves up when it has focus or a
  value. For text that can be long, such as the patterns of the naming scheme,
  `entryRow` has `wrap`: the field grows with it (`field-sizing`).
- `.property`: a read-only value next to its title.

A skin can lay these out as the forms of its system, differently on wide and
narrow windows ([`form-layout.ts`](../src/styles/form-layout.ts)): without the
card, in two columns, each row a card, labels beside or above their field, and
check boxes instead of switches. So build a form from these rows, and a number
with `numberRow`, not from styles of its own.

A row with more to tell than fits opens in place
([`expander.ts`](../src/styles/expander.ts), AdwExpanderRow): a `<details>`
that starts closed, with a chevron at its end. The closed row says in
[pills](#pills) what is inside. _Upload to collection_ shows its files so.

Track lists use the same card from [`track-list.ts`](../src/styles/track-list.ts).

A list that scrolls in a pane of its own shows a dashed line along its top or
bottom edge while there is more to scroll to on that side, like GTK's
undershoot, which a skin can change (`--undershoot-line`): see [`undershoot.ts`](../src/styles/undershoot.ts). Lists that
scroll with the page don't: the header bar's shade is their edge.

### Track rows

What follows is the app's own look. A skin can leave parts out, reorder them,
set their widths, and have the artist, album and file type as columns in rows of
at least 40rem (`--track-…`, in [PLUGINS.md](PLUGINS.md#track-rows)). Take sizes
in a row from those properties. The playing state always shows: before the title
where there is no number.

[`track-nav.ts`](../src/styles/track-nav.ts): a track row is an activatable
AdwActionRow, at least 3.5rem high, everything centred in its height:

- **Prefix:** the track number, dimmed and lined up at its end (with the disc,
  "1 • 4", on albums of more than one disc). The playing row shows a play or
  pause icon there instead, with "Playing" or "Paused" for screen readers.
  Lists of tracks from many albums have no number; the icon goes before the
  title.
- **Title** over a dimmed subtitle: the track artist, then the album where
  the list shows it, then any [pills](#pills), such as _Played 12 times_. Long
  titles wrap.
- **Suffixes:** the duration, dimmed, with the time played (or the file type)
  below it; then the ⋯ menu button, flat and round, close to the row's end.
- **The playing row** is tinted `--primary-subtle` in the accent colour, with
  only its title in bold.
- **Activating:** outside a listbox the title is a button stretched over the
  whole row, so a click anywhere on the row, Enter and Space play the track,
  and the row shows `--hover-bg` and `--active-bg`. In the column browser's
  listbox the list moves the focus and plays; the row then has no button and
  its menu button is not a tab stop.

### Buttons

From [`buttons.ts`](../src/styles/buttons.ts):

- **Suggested** (`btn-primary`): the accent; one per view at most, for the
  action you expect people to take.
- **Default** (`btn-secondary`): neutral, for everything else.
- **Destructive** (`btn-destructive`): neutral with red text, for unlinking,
  clearing and deleting.
- **Flat**: icon buttons in bars, with only a hover and press layer.

Buttons are bold, with `--radius-small` corners. Icon-only buttons are at
least 36 × 36 pixels and have a `title` and an `aria-label`. The `title` is
its tooltip.

The capitals of a button's text are in its middle with every font
(`text-box`). Set the room above and below it with `--btn-padding`, as its
height follows from that. An icon next to the text has its middle there too, and
a button with only an icon goes without. So do pills: at their size it made most fonts
worse.

Buttons in a row, such as Play, Queue and what plugins add on the album page,
are 0.5rem apart with a flex `gap`, never with margins or the space between
tags. An icon-only button there is a square as high as the others. A row that
does not fit goes on on the next line.

### Player buttons that stay on

Love, shuffle and a plugin's overlay, such as lyrics, stay on until chosen
again. While on they have the class `active`: the accent colour on
`--active-bg`. One that shows and hides something also has `aria-pressed`, and
keeps the same name in both states.

### Paused

The art of a paused track, in the player and on Now playing, is darkened with
a white pause symbol in the middle, in the on-screen-display colours of a
toast ([`paused-art.ts`](../src/styles/paused-art.ts)), and its progress bar is
dimmed. Nothing pulses: that says the app is busy.

### Toggle groups

[`toggle-group.ts`](../src/styles/toggle-group.ts): AdwToggleGroup, to choose
one of a few options that all fit side by side. A trough of `--button-bg` with
the chosen one raised in it, and a thin line between two that are not chosen;
never the accent. A skin gives the row the shape of its system: linked, as in
GTK 3, apart, or with a line under the chosen one. Two groups side by side are
equally high; the less important one is `.small`, with less room. The toggles
are words (the period and source in the listening history plugin) or icons with a
`title` and an `aria-label` (the style switcher). Mark the chosen one with
`aria-current` on a link, `aria-pressed` on a button or `aria-checked` on a
menu item.

### Icons

Symbolic icons only: single-colour line icons drawn in `currentColor`, made
with `symbolIcon()` in [`src/components/icons/`](../src/components/icons/) (a
24 × 24 grid, 1.8 stroke, round ends). They take the colour of the text next
to them. Add new icons there, in the same style.

### Dialogs

[`dialog.ts`](../src/styles/dialog.ts): AdwDialog, a modal `<dialog>` over
the window with its own header bar: the title in the centre, a round close
button at the end and, on a page inside the dialog, a back button at the
start. It closes on Escape, the close button or a click outside it
(`closedby="any"`), and gives the focus back to what had it. It is
`--dialog-width` wide and at most 90% of the window high; on phones (below
576px) it is a sheet at the bottom. An alert, which asks something, is small
and only as wide as its text needs. A skin can set other sizes, and keep
either a window in the centre on phones or let a dialog fill the screen.

Behind every modal dialog the page is behind frosted glass, where Adwaita only
dims it
([`dialog-backdrop.ts`](../src/styles/dialog-backdrop.ts), which `dialog.ts`
includes), so the focus is on the dialog.

- **Preferences** (AdwPreferencesDialog): a view switcher for its pages
  takes the title's place in the header bar; on phones it is a bar at the
  bottom, icon above label. A skin can have the pages elsewhere on a wide
  window (`--preferences`). The arrow keys move between pages. Each page is
  a column of preferences groups made of boxed lists. An update waiting
  shows as a banner (AdwBanner) under the header bar.
- **About** (AdwAboutDialog): the app icon, name, developer and version,
  which looks for a new one, then the links (website, source, issues) with
  an external-link icon and the What's New, Credits, Legal and
  Troubleshooting pages with a chevron. What's New is the changelog, in the
  look of the app: its versions are headings of a list, which stick or not as
  everywhere, and its bullets have the colour of the text.
- **Keyboard Shortcuts** (AdwShortcutsDialog): sections of rows, each a
  title and its keys as `<kbd>` caps.
- **Properties** of a track: its album art, then groups (Track, Audio,
  File) of property rows, each a title with its value at the end; the
  file's location is a row of its own, with the path below its title. It
  is up to 56rem wide: with room the art sits beside the groups, and from
  52rem Track and Audio sit side by side (a container query on the
  dialog's content).

Addresses that used to be pages, such as `/settings/appearance`, open the
dialog over Home.

### The playlist on Now playing

One element over the page, which the styles in
[`now-playing.ts`](../src/styles/now-playing.ts) show in two ways. The page
itself stays as it is.

- **From 1000px wide:** a floating panel of frosted glass at the end, 22.5rem
  wide, with a header bar with its title and a round close button. The rows are
  on the glass, without a card. It keeps 1.25rem from the edges, further in than a plugin's
  overlay, which it may lie over. It ends above the controls, which stay in use.
  Its button, its close button and Escape close it. Whether it is open is
  remembered.
- **Narrower:** a bottom sheet over the page, at most 40rem wide, with rounded
  top corners and a drag handle, and frosted glass behind it. It follows the
  finger. A click beside it, its handle and Escape close it too, and it always
  starts closed.

Its button is one that [stays on](#player-buttons-that-stay-on). On phones it
stays out of the menu.

### Menus

[`popover-menu.ts`](../src/styles/popover-menu.ts): a GtkPopoverMenu. A
`.menu-button` with `popovertarget` opens a `[popover]` of `role="menu"`
items, in the top layer, anchored to the button with CSS anchor
positioning: below it and lined up with its end, flipped to its start or
above it where there is no room. Items are buttons or links with
`role="menuitem"`, 34px high; a hairline (`role="separator"`) parts the
sections. Arrow keys, Home and End move between items, Escape or a click
outside closes it. A menu for a row also opens with a right-click, at the
pointer, a long press or the Menu key; Shift with a right-click gives the
browser's own. Items are verbs or places in sentence case: "Love
track", "Go to artist", "Properties".

- **The track menu** (view-more-symbolic, "Track menu"), at the end of every
  track row: Love track or Unlove track; then Go to album (left out where the
  list is that album) and Go to artist; then what plugins add, such as Start
  artist radio; then Properties. A section without items has no line.
  Each item has an icon before it; a skin can leave those out, with
  `--menu-icons`. Love and Unlove show once Last.fm says which applies, and not
  at all without Last.fm.

- **The menu of an artist or album in Browse** opens only at the pointer, or with
  the Menu key at the row, which stays marked while it is open. An album has Play
  album and Queue album, then what plugins add; an artist only what plugins add.
  With nothing to show, it is the browser's own menu.

- **The Now playing menu** (view-more-symbolic, "Now playing menu"), on the
  player bar, and on Now playing on every screen narrower than 768px. On a wider
  screen the bar has buttons for its own actions: its menu then has only Upload to
  collection and what plugins add, and is away without them. A skin can have
  buttons there instead (`--player-plugins`). On a narrow one only
  play/pause stays beside it on the bar; on Now playing so do previous, next and the
  playlist's button. The menu then has Previous and Next track, on the bar; Love or
  Unlove track, Shuffle and Upload to collection; Play on and _Be the remote for_, when
  there are devices; what plugins add; and on the bar, closing the player. Each item has the
  icon of the button it replaces before its label. What can be on has
  `role="menuitemcheckbox"` and a check mark at its end; a plugin's overlay
  has none on the bar, where it opens Now playing.

### Toasts

[`app-toast.ts`](../src/components/toast/app-toast.ts): an AdwToast, a short
message in a dark pill at the bottom of the window, above the player.
Send a `ToastEvent` from anywhere with the message; for work that takes a
while, pass its promise too: the toast shows a spinner until it settles,
then the message the promise gives, or the failure message. It goes after
5 seconds or with its close button; a newer toast replaces it. Use it for
the outcome of an action the page does not already show, never for errors
that need a decision (use a dialog). A toast may offer a follow-up, such as
_Details_, as `actions`: each is a flat button, using one closes the toast,
and a toast with actions stays until it is closed.

### Search matches

What was searched for has a tint of the accent behind it in the results, with
the CSS Custom Highlight API ([`search-matches.ts`](../src/utils/search-matches.ts)):
at the start of words, or inside them where no word starts with it. A component
whose text it marks needs the styles of
[`search-match.ts`](../src/styles/search-match.ts).

### Tooltips

[`app-tooltip.ts`](../src/components/tooltip/app-tooltip.ts): a GtkTooltip,
white on the dark of a toast, below what it is about or above it where that
does not fit. Set a `title`, in the app or in a plugin, and it shows in place
of the browser's: half a second after the pointer rests on it or the keyboard
gets there, and sooner for the next one along. For something tall, such as
the art on Now playing, it is at the pointer. It is a `popover="hint"`: it
leaves an open menu open, and goes when one opens.

### Drop overlay

While files are dragged over the window, it acts like a modal dialog: the
whole app is behind frosted glass, under a dashed box in the accent colour with
"Drop to play" ([`lit-musicdb.ts`](../src/styles/lit-musicdb.ts)). The box has
the dialog shadow, appears as a dialog does, over 0.2 s (at once with reduced
motion), and never takes pointer events. It shows only when a drop can play: signed in, the
collection loaded, and no dialog open.

A skin sets its line, corners and colour with `--drop-border`, `--drop-radius`
and `--drop-tint`.

### Pills

[`tag.ts`](../src/styles/tag.ts): a pill, `.tag` in the code, is small and neutral, on
`--button-bg`, in bold 0.75rem text, with one short fact about an item. In a
track row it comes last in the subtitle, after a space rather than a "•".
Never use the accent for it; the accent marks what plays. Use it for:

- **Play counts:** _Played 12 times_ in a plugin's playlist of most played tracks, and
  _12 plays_ on the page of the listening history plugin: at the end of a ranking's row,
  and below the names of the top artist, album and track.
- **Dropped files** ([`dropped.ts`](../src/styles/dropped.ts)), to say where
  audio comes from: _Dropped file_ next to the playing track, _Not in
  collection_ or _Dropped file · in collection_ in track rows.
- **Uploads:** what happens to a file, on its closed row in _Upload to
  collection_: _2 details added_, _ReplayGain added_, _1 warning_.

A pill is plain text, unless it offers a choice: then it is a button, as
_Dropped file · in collection_ is, which opens a popover that compares the
two copies.

### Frosted glass

[`frosted-glass.ts`](../src/styles/frosted-glass.ts): a see-through panel
with the page blurred behind it. Use it only where the content behind matters:
the player, the panels over album art on the now playing screen, and the page
behind a dialog. Never animate the blur itself, only the opacity of the glass.

Now playing is glass over its own album art, which covers the page. There the
blur is a `filter` on the art, not a `backdrop-filter` on the page over it: a
glass panel inside an element with a `backdrop-filter` sees nothing behind that
element. In the app's own look the blur is so strong that only the colours of
the art are left, and in light a white veil lifts dark art, in dark a black one
dims light art (`--soft-backdrop`). The header of an album has the same. A skin
has the lighter blur of the glass, unless it asks for this one.

The panel of a plugin's overlay on Now playing is the app's, in
[`plugin-overlay.ts`](../src/components/plugins/plugin-overlay.ts): 0.5rem clear
of the edges and of the controls, with a layer under the glass that dims the
art, so that its text reads on any cover. With only a message it is as small as
that, at the bottom of the art.

### Empty states

When a list has nothing to show, say what to do in one short sentence,
centred and dimmed, such as "Choose an artist". Don't leave the area blank.

### Loading

A page has its final size from the start, so nothing jumps once an answer is
there.

- **Known rows, unknown values:** draw the rows at once, greyed out, with "…"
  for what is still to come, as _Web services_ in Preferences does.
- **Read first, then show:** what comes from the device itself is there in a
  few milliseconds. Read all of it before drawing, in one go, as the Playlists
  page does. Never show an empty state before you know that it is empty.
- **Spinners** show only after 0.6s: one that comes and goes is a flicker.
  So does the one in the middle of album art that is still loading.
- **Tabs** keep their pages while the dialog is open (`AdwViewStack`), so
  choosing a tab doesn't load it again.

## Website

The website ([`site-src/`](../site-src/)) follows this guide too, with copies
of the tokens and components in
[`site.css`](../site-src/site.css): change them there as well when they change
in the app. As a page to read rather than an app to use, it differs in:

- **Larger type:** headings up to 3.75rem, and more space between sections.
- **The accent** is always libadwaita blue, as there is no album art to follow.
  Besides links, suggested buttons and focus rings, it marks one thing: the
  second line of the page's main heading.
- **No JavaScript** for the theme or the tour: radio buttons and `:has()` mark
  the chosen one in the toggle group and the view switcher. A script only
  remembers the theme for the next page.
- **Pages crossfade** as in the app, under a header bar that stays as it is:
  a view transition between documents, in `site.css`. The menu has the site's
  pages, with the current one filled; on narrow screens it is a row below the
  name.

## Motion

- **Everything takes 0.2s** (`--motion`, and `--motion-fast`, `--motion-colour`
  and `--motion-dialog`, which a skin can set apart to follow its system), however far it moves: longer feels
  slow. Only what loops, such as a spinner, or follows the music, such as the
  seek bar, has a time of its own. A delay before something shows, as for a
  tooltip, is not part of it.
- **Colour changes** all animate the same way: 0.2s linear, with
  `transition: var(--colour-transition)`. Add it to anything whose colour or
  background can change, including when the theme or accent changes. Append
  other transitions to it rather than replacing it.
- **Easing:** `ease-out` for what appears or moves a little, and
  `--slide-easing` for what crosses a larger part of the window, such as the
  player and the titles of a track.
- **Animate `opacity`, `translate`, `scale` and `rotate`**, which are cheap to
  draw. Never a blur, and no `transition: all`. The height of an expander, and
  of a row that comes or leaves, are the exceptions.
- **CSS only:** transitions with `@starting-style`, and `allow-discrete` for
  what goes to `display: none`. They turn around halfway when the user does.
- **Respect reduced motion.** Under `prefers-reduced-motion: reduce`, turn off
  movement; colour changes may stay.

What moves, and how:

| What                        | How                                                                                                                                            |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Pages                       | Crossfade, whichever way they are opened. They never slide. The bars and the player stay as they are                                           |
| Album art, opening a page   | A cover grows into the large art on the page it opens                                                                                          |
| Change of track             | Art, titles and backdrop move at once: the old ones make way as the new ones come in                                                           |
| Player                      | Rises from the bottom when the music starts; slides down and fades when it closes                                                              |
| To Now playing, and back    | The player's art, seek bar, titles and buttons grow into those there; the player slides away at the bottom. A skin chooses what moves, and how |
| The same, with small art    | The whole player grows into the glass panel, its art along with it                                                                             |
| Dialogs                     | Fade in and grow a little; on a phone they slide up as a bottom sheet                                                                          |
| Tabs in Preferences         | The chosen page fades in                                                                                                                       |
| Behind a dialog             | The frosted glass fades in                                                                                                                     |
| Toasts                      | Fade in and slide up a little                                                                                                                  |
| Tooltips                    | Fade                                                                                                                                           |
| Menus                       | Open at once                                                                                                                                   |
| Expander rows               | Open to their height, while the chevron turns                                                                                                  |
| Rows of Recently listened   | A new one opens to its height as it fades in, and closes as it leaves; the others move along                                                   |
| The same, as the app starts | The placeholders clear up from the top down (`sibling-index()`), all within 0.2s                                                               |
| Search bar, offline banner  | Slide down                                                                                                                                     |
| The playlist on Now playing | The panel grows out of its button, and shrinks back into it; the sheet slides up, and follows the finger                                       |
| A plugin on Now playing     | Its panel keeps its size while it loads, and changes only once there is an answer                                                              |

- **Page changes and the player** are view transitions
  ([`view-transitions.css`](../src/styles/view-transitions.css)). Name what
  takes part there, as a `::part` of `lit-musicdb`: a `view-transition-name` in
  a component's own styles does nothing. What moves between the player and
  Now playing has a part in both, `player-…` and `np-…`, and gets its name from
  a `--playing-…` property, so a skin can turn it off with `none`. Text moves
  as wide as it is, a line at a time, or its letters would stretch. The player
  itself takes half the time: it goes first, and is back before the rest lands
  on it. Frosted glass blurs only on a `::view-transition-group`, not on the
  pictures in it: to move glass, move the group.
- **A change of track** uses the classes in
  [`motion.ts`](../src/styles/motion.ts), so skipping on halfway goes on from
  there.
- **Plugins** use `var(--motion, 0.2s)` and `--colour-transition`: see
  [the plugin docs](PLUGINS.md). The [website](#website) and the Cast receiver
  keep to the same rules, with copies of the values.
- A focus ring or selection that moves between items doesn't animate: it is
  already in its final colour, so it never fades in from the text colour.
- Never take someone away from what they are doing: the column browser follows
  the playing track only while it shows the playing album, and not while someone
  types in a filter.
- When the playing track changes and the app follows it, scroll it to the
  middle of its list, so what comes next shows below it. That scroll is
  smooth: the list glides to the next track. Opening a page puts it there
  at once, and so does the keyboard. With reduced motion it jumps too. The
  choice is in the CSS (`--follow-scroll`, read by
  [`follow-scroll.ts`](../src/utils/follow-scroll.ts)).

## Accessibility

- **Focus:** every focusable thing shows a 2px `--focus-ring` outline on
  `:focus-visible`, 2px outside the element, or inside it when it sits in a
  list. Use `focusRing` and `focusRingInside` of
  [`focus-ring.ts`](../src/styles/focus-ring.ts), so that a skin can change it. A list that you move through with the arrow keys marks its
  current item the same way.
- **Keyboard:** lists are listboxes with arrow keys, Home, End and
  type-to-find; Enter opens or plays. Rows outside a listbox, such as track
  rows, are a Tab stop each and play with Enter or Space. Nothing needs a
  mouse or a hover.
- **High contrast:** check Windows high contrast mode (`forced-colors:
active`). Use system colours there (`SelectedItem`, `LinkText`) for what
  must stand out, and prefer borders to shadows for lines that must stay.
- **More contrast and less transparency:** with `prefers-contrast: more` and
  `prefers-reduced-transparency: reduce`, `base.css` changes custom properties
  over those of any skin. Take lines from `--border-colour` and glass from
  `--frosted-glass`, and a component follows without rules of its own.
- **Contrast:** text meets WCAG AA in both themes. Don't put dimmed text on
  the accent colour.
- **What plays:** [`announceTrack()`](../src/utils/announce-track.ts) tells a
  screen reader which track starts, with `ariaNotify()`. What shows on the page
  by itself, such as a toast, is a `role="status"`.
- **Labels:** icon buttons and art that you can click have an accessible name
  that says what they do or show.

## Writing

- **British English:** colour, visualisation, favourite.
- **Sentence case** for everything: titles, buttons, menu items and settings
  ("Dynamic accent colour", not "Dynamic Accent Colour").
- **Short and plain.** Say what something does for the listener, not how it
  works. A setting's subtitle completes the sentence "This setting…":
  "Take the accent colour from the album art".
- **Use the app's own words,** as defined in [DOMAIN.md](DOMAIN.md): album
  artist, playlist, scrobble, follow the playing track.
- Name a setting the same everywhere it appears: in the app, the changelog and
  the docs, in _italics_ or quotes in running text.
- Messages say what happened and what to do next. Don't blame the listener,
  and don't use exclamation marks.
