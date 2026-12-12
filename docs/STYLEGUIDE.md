# JSMusicDB style guide

How JSMusicDB looks, moves and reads, and how to build new screens that fit.
The app follows GNOME's [libadwaita](https://gnome.pages.gitlab.gnome.org/libadwaita/)
and its [Human Interface Guidelines](https://developer.gnome.org/hig/): when
this guide says nothing about something, do what libadwaita does.

The values live in code, not here. Colours and shadows are in
[`src/styles/themes.ts`](../src/styles/themes.ts), shared tokens in
[`src/styles/base.css`](../src/styles/base.css), and the shared component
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

| Token            | Light     | Dark      | Use                                                   |
| ---------------- | --------- | --------- | ----------------------------------------------------- |
| `--background`   | `#fafafb` | `#222226` | The window: page backgrounds.                         |
| `--background2`  | `#ebebed` | `#2e2e32` | Recessed areas inside a page.                         |
| `--background3`  | `#ffffff` | `#36363a` | Cards and boxed lists.                                |
| `--headerbar-bg` | `#ffffff` | `#2e2e32` | Header bar, letter bar and other top and bottom bars. |
| `--sidebar-bg`   | `#ebebed` | `#2e2e32` | The sidebar and the column browser's column headers.  |

Each surface has a matching shade for the edge where it meets the page:
`--headerbar-shade` (with `--headerbar-soft-shade` for its shadow) and
`--sidebar-shade`. Use `--border-colour` only for hairlines between rows.

For a see-through version of a surface, use the `-seethrough` variants
(`--headerbar-bg-seethrough`, `--sidebar-bg-seethrough`,
`--background-seethrough`), which are the surface at 90%.

### Text

- `--text-color` for all text. Don't use pure black or white.
- Secondary text is dimmed with opacity, not a grey: the `muted` class or
  `opacity: var(--dim-opacity)` (0.7). It then stays right on any surface and
  in both themes.
- Text on the accent colour uses `--letter-color`.

### Accent

- `--primary` is the accent. With _Dynamic accent colour_ on, it comes from the
  album art of the playing album, or the selected one in the column browser;
  otherwise it is libadwaita blue (`#1a5fb4` light, `#78aeed` dark). Its
  lightness is clamped per theme so text on it stays readable.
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

A selected item in a navigation list (the sidebar, the browser's columns)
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
┌──────────────┬──────────────────────────────┐
│ JSMusicDB  ☰ │        Header bar            │  top bars: one unit,
│ Search       │ Letter bar (wide screens)    │  shade under the last one
│ Home         ├──────────────────────────────┤
│ Artists      │                              │
│ …            │  Page                        │
├──────────────┴──────────────────────────────┤
│ Player (while something plays)              │  bottom bar
└─────────────────────────────────────────────┘
```

The window follows libadwaita's AdwOverlaySplitView and the GNOME HIG.

- **The sidebar** has the sidebar colour, with its shade against the page.
  On wide screens it is docked beside the page, `--nav-width` wide, from the
  top of the window to the player. Its own header bar holds the app's name
  and the main menu, above a search entry and the views, each a labelled
  row.
- **Collapsed**, on narrower screens and on Now playing, the sidebar is an
  overlay. The header bar's sidebar button (`sidebar-show-symbolic`) at the
  start opens it; it slides over the page, which is dimmed behind it, not
  blurred and not pushed aside. A swipe back, a tap on the page or Escape
  closes it; it has no close button.
- **The header bar** has the page's title in the centre, with a subtitle
  where it helps (an album's artist, a search's query). While the sidebar
  is collapsed it also has the sidebar button at the start and the main
  menu at the end.
- **The main menu** (`open-menu-symbolic`, "Main menu") holds the app-wide
  items only: Preferences and About JSMusicDB. It is never for moving
  between views; the sidebar does that. An update waiting is marked on its
  button and on Preferences.
- **Top bars** stack into one unit in the header bar's colour. Only the lowest
  bar casts the shade: the letter bar when it shows, otherwise the header bar.
  A new bar under the header follows the same rule.
- **The player** is a bottom bar with the shade line on top. It is frosted
  glass: the page shows through, blurred.
- **Full-screen views** such as Now playing go edge to edge. The header bar
  floats over them, see-through and without a shade, and the sidebar is
  collapsed.

Pages that scroll set their sticky headings below `--app-top`, the height of
the bars above them.

### Screen sizes

| Name | From   | What changes                                                     |
| ---- | ------ | ---------------------------------------------------------------- |
| sm   | 0      | Phone: one column, the sidebar behind the sidebar button.        |
| md   | 576px  | Larger phone or small tablet.                                    |
| lg   | 768px  | Tablet: the visualisation on the now playing screen.             |
| xl   | 1024px | Desktop: the docked sidebar, the letter bar, the column browser. |
| xxl  | 1400px | Wide desktop.                                                    |

Use these breakpoints, written as `min-width` queries, and the helpers in
[`responsive.ts`](../src/styles/responsive.ts) (`md-up`, `xl-up`, `lg-down`
and so on). Design for the phone first, then add.

### Spacing

Space comes in steps of a quarter rem: 0.25, 0.5, 0.75, 1, 1.5 and 2rem. Rows
inside a list have 0.75rem between their parts; groups and cards on a page
have 1.5rem between them.

## Typography

- **Font:** Adwaita Sans, falling back to Cantarell and the system font. Don't
  set another font.
- **Sizes:** body text 1rem. Secondary text 0.875rem (`small`). Section
  headings 1.25rem bold. Page and album titles 1.5rem extra bold (800).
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
  value.
- `.property`: a read-only value next to its title.

Track lists use the same card from [`track-list.ts`](../src/styles/track-list.ts).

### Buttons

From [`buttons.ts`](../src/styles/buttons.ts):

- **Suggested** (`btn-primary`): the accent; one per view at most, for the
  action you expect people to take.
- **Default** (`btn-secondary`): neutral, for everything else.
- **Destructive** (`btn-destructive`): neutral with red text, for unlinking,
  clearing and deleting.
- **Flat**: icon buttons in bars, with only a hover and press layer.

Buttons are bold, with `--radius-small` corners. Icon-only buttons are at
least 36 × 36 pixels and have a `title` and an `aria-label`.

### Icons

Symbolic icons only: single-colour line icons drawn in `currentColor`, made
with `symbolIcon()` in [`src/components/icons/`](../src/components/icons/) (a
24 × 24 grid, 1.8 stroke, round ends). They take the colour of the text next
to them. Add new icons there, in the same style.

### Frosted glass

[`frosted-glass.ts`](../src/styles/frosted-glass.ts): a see-through panel
with the page blurred behind it. Use it only where the content behind matters:
the player, and the panels over album art on the now playing screen.

### Empty states

When a list has nothing to show, say what to do in one short sentence,
centred and dimmed, such as "Choose an artist". Don't leave the area blank.

## Motion

- **Colour changes** all animate the same way: 0.25s linear, with
  `transition: var(--colour-transition)`. Add it to anything whose colour or
  background can change, including when the theme or accent changes. Append
  other transitions to it rather than replacing it.
- **Movement** (sliding, fading in) is short, 0.2s ease or ease-out, from
  [`motion.ts`](../src/styles/motion.ts). Page changes use view transitions.
- **Respect reduced motion.** Under `prefers-reduced-motion: reduce`, turn off
  movement; colour changes may stay.
- A focus ring or selection that moves between items doesn't animate: it is
  already in its final colour, so it never fades in from the text colour.
- When the playing track changes and the app follows it, scroll it to the
  middle of its list, so what comes next shows below it.

## Accessibility

- **Focus:** every focusable thing shows a 2px `--focus-ring` outline on
  `:focus-visible`, 2px outside the element, or inside it (`-2px`) when it sits
  in a list. A list that you move through with the arrow keys marks its
  current item the same way.
- **Keyboard:** lists are listboxes with arrow keys, Home, End and
  type-to-find; Enter opens or plays. Nothing needs a mouse or a hover.
- **High contrast:** check Windows high contrast mode (`forced-colors:
active`). Use system colours there (`SelectedItem`, `LinkText`) for what
  must stand out, and prefer borders to shadows for lines that must stay.
- **Contrast:** text meets WCAG AA in both themes. Don't put dimmed text on
  the accent colour.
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
