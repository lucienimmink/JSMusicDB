# Layout Plan: View Switcher, Search Bar and Preferences Dialog

**Status:** steps 1 to 3 are done, on the `feature/new-layout` branch and
under Unreleased in the [changelog](../CHANGELOG.md). Some parts ended up
different from the first plan; this document describes what was built, and
says where it changed. What is left before the layout ships is under
[Before going live](#before-going-live).

## Goal

Bring the window closer to libadwaita and the
[GNOME HIG](https://developer.gnome.org/hig/), in three moves:

1. **Search moves to the header bar.** A search button opens a search bar
   that slides down over the header bar. Results show as you type.
2. **The main menu opens every preferences page.** Accounts, Playback,
   Appearance and Library each get an item. They open a preferences dialog
   at that page, as AdwPreferencesDialog does, instead of a page of their
   own. About becomes an about dialog, and Keyboard Shortcuts a shortcuts
   dialog.
3. **A view switcher replaces the sidebar.** The main views sit as tabs in
   the centre of the header bar on wide screens, and in a bar at the bottom
   on phones, as AdwViewSwitcher and AdwViewSwitcherBar do. Artists, albums
   and search results open as pages with a back button, as
   AdwNavigationView does.

## Why a view switcher

The HIG offers three ways to move between an app's main views:

- **A sidebar** (AdwNavigationSplitView, AdwOverlaySplitView), for apps with
  many views, such as Settings or Files. That is what the app had, and it
  took room from the music on every page.
- **A view switcher**, for "between three and five views". It is what
  GNOME Music, Clocks and Software use. On phones it becomes a bottom bar,
  the layout people know from every music app on their phone.
- **Hierarchical pages only**, with no top-level switching. That is too
  little for a library with several ways in.

The sidebar had nine entries (Home, Letters, Artists, Browse, Albums, Years,
Playlists, Now playing, Local scrobble cache). Several were other ways to
reach the same music, or not places at all. Folded into the views they
belong to, four tabs are left, or five on wide screens with the column
browser on, which is in the view switcher's range:

| Before               | Now                                                                                                                                       |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Home                 | **Home** tab.                                                                                                                             |
| Artists              | **Artists** tab.                                                                                                                          |
| Letters              | Gone as a view. `/letters` goes to `/artists`. The letter bar stays, as a setting.                                                        |
| Browse               | Its own **Browse** tab, on wide screens (from 1024px) with the column browser on. It then takes the place of the Artists and Albums tabs. |
| Albums               | **Albums** tab.                                                                                                                           |
| Years                | A choice on **Albums**: group by name or by year, in the view's menu. `/years` goes to `/albums/by-year`.                                 |
| Playlists            | **Playlists** tab.                                                                                                                        |
| Now playing          | Not a tab: the player opens it, as before.                                                                                                |
| Local scrobble cache | Preferences › Accounts, a "Saved scrobbles" row with the number of tracks waiting. `/scrobble-cache` opens the dialog there.              |

(The first plan had the Artists tab show the columns. Having to pick
"Artists" to browse albums too was confusing, so Browse became a tab of
its own.)

## The window

Wide screens (from 576px):

```
┌─────────────────────────────────────────────────────────┐
│     [ Home | Artists | Albums | Playlists ]    ⋮ 🔍 ☰ │  header bar
├─────────────────────────────────────────────────────────┤
│                                                         │
│  Page                                                   │
│                                                         │
│  ╭───────────────────────────────────────────────────╮  │
│  │ Player                                            │  │  floating
│  ╰───────────────────────────────────────────────────╯  │
└─────────────────────────────────────────────────────────┘
```

`⋮` is the Albums menu, on the Albums view only. With the column browser
on, from 1024px, the tabs are Home, Browse and Playlists.

While searching, the search bar covers the header bar:

```
┌─────────────────────────────────────────────────────────┐
│        [ Search the library…                     ] ✕   │  search bar
├─────────────────────────────────────────────────────────┤
```

A page opened from a view, such as an artist, keeps the tabs, adds a back
button and shows its title in the page:

```
┌─────────────────────────────────────────────────────────┐
│ ‹   [ Home | Artists | Albums | Playlists ]       🔍 ☰ │
├─────────────────────────────────────────────────────────┤
│  Ayreon                                                 │
│  27 albums                                              │
```

Phones (below 576px):

```
┌───────────────────────────┐
│ ‹        Artists     🔍 ☰ │  header bar: back (on pushed pages), title
├───────────────────────────┤
│  Page                     │
│ ╭───────────────────────╮ │
│ │ Player                │ │  floating
│ ╰───────────────────────╯ │
├───────────────────────────┤
│ Home Artists Albums Lists │  view switcher bar, on every page
└───────────────────────────┘
```

## Constraints

- **The web platform first**, as in the [plugin plan](PLUGINS-PLAN.md):
  native `<dialog>`, the popover API, CSS custom properties and container
  queries. No UI framework.
- **Every URL keeps working.** Old routes (`/letters`, `/years`,
  `/settings/:page`, `/scrobble-cache`) send you to where that content went,
  with `replaceState`, so bookmarks and the back button behave. `/browse`
  stays a route of its own.
- **The style guide stays true.** Neutral selection, one accent, the
  surfaces and shades in [STYLEGUIDE.md](STYLEGUIDE.md). Each step updates
  the guide and the changelog with the change; the screenshots are still to
  do.
- **Keyboard first.** Everything here works without a pointer, and keeps
  the focus where people expect it.

## Step 1: Search in the header bar (done)

**What it looks like.** A search button (`system-search-symbolic`) at the
end of the header bar, before the main menu. It is a toggle: pressed while
the search bar is open. The search bar slides down **over** the header bar,
in the header bar's colour, with a centred entry at most 30rem wide.
(The first plan put it under the header bar, as a second bar; covering the
header bar keeps the page where it is.)

**How it works.**

- The button, Ctrl+F, or typing a letter anywhere outside a field opens the
  bar and puts the focus in the entry ("type to search", as AdwSearchBar's
  key capture does).
- Results show as you type, after 250ms. The first query pushes
  `/search/:query`; later ones replace it, so Back leaves the search in one
  step.
- Escape, or the ✕ in the bar, closes it and goes back to where the search
  started. Enter moves the focus to the first result.
- The bar also closes when the focus leaves it, keeping the results, and
  when you go back to where the search started.
- In the installed app, the bar is part of the window's drag area, except
  for the entry and the button.

**Code.**

- [search-bar.ts](../src/components/search/search-bar.ts), placed under
  `main-header` in [LitMusicdb.ts](../src/LitMusicdb.ts), fixed at the top
  over the header bar. `--app-top` does not change while it is open.
- [header.ts](../src/components/header/header.ts) has the toggle;
  [navigation-service.ts](../src/services/navigation-service.ts) has a
  `search-request` event.
- [search.ts](../src/components/search/search.ts) only shows results, with
  "Search" and the query as its title in the page.

## Step 2: Preferences, About and Shortcuts in the main menu (done)

**The menu.** Sections, the HIG's way of grouping items in a menu, with the
shortcuts shown next to their items:

```
┌──────────────────────────────┐
│ Restart to update            │  only while an update waits
├──────────────────────────────┤
│ Preferences                  │  section label
│   Accounts                   │
│   Playback                   │
│   Appearance                 │
│   Library                    │
├──────────────────────────────┤
│ Keyboard Shortcuts    Ctrl+? │
│ About JSMusicDB              │
└──────────────────────────────┘
```

The HIG asks for a single "Preferences" item. Listing the pages goes
against that, on purpose: there are only four, and each is one click
closer. Ctrl+, opens Preferences, Ctrl+? Keyboard Shortcuts.

**The preferences dialog.** Preferences are a dialog over the current view,
as AdwPreferencesDialog is:

- A modal `<dialog>`, about 40rem wide and at most 90% of the window high,
  with a view switcher at the top for its four pages. On phones it fills
  the screen. It closes on Escape, its close button or a click outside it.
- Each menu item opens the dialog at its page. `/settings/:page` still
  works: it opens the dialog at that page over Home.
- The update notice ([update-alert.ts](../src/components/alerts/update-alert.ts))
  is a banner at the top of the dialog, with a Restart button, as AdwBanner
  is.
- The library statistics moved from About to Library. Accounts has the
  "Saved scrobbles" row; Appearance has the letter bar switch.

**The about dialog.** As AdwAboutDialog: the app icon, name, version and
links to the website, the source and the issue tracker, with Credits, Legal
and Troubleshooting as pages inside it. `/settings/about` opens it.

**The shortcuts dialog.** As AdwShortcutsDialog: every shortcut, in groups,
including Ctrl+F, Escape, Alt+← and the player keys.

**The update mark.** Stays on the menu button. In the menu it is the first
item, "Restart to update", shown only while an update waits. It does what
it says.

**Code.**

- [popover-menu.ts](../src/components/main-menu/popover-menu.ts), a base
  for popover menus, used by
  [main-menu.ts](../src/components/main-menu/main-menu.ts) and the Albums
  menu.
- [settings.ts](../src/components/settings/settings.ts) is the
  `preferences-dialog`;
  [about-dialog.ts](../src/components/about/about-dialog.ts) and
  [shortcuts-dialog.ts](../src/components/shortcuts/shortcuts-dialog.ts)
  are new. Shared styles in [dialog.ts](../src/styles/dialog.ts) and
  [dialog-rows.ts](../src/styles/dialog-rows.ts).
- [navigation-service.ts](../src/services/navigation-service.ts): a
  `dialog-request` event and `openDialog`; old routes map to a dialog.
  [LitMusicdb.ts](../src/LitMusicdb.ts) loads each dialog when first
  needed. The `menu-request` event is gone.
- The settings routes and the Letters page are gone.

## Step 3: The view switcher (done)

**Wide screens.** The view switcher sits in the centre of the header bar.
Each tab has an icon and a label, side by side (below 768px, the icon above
the label). The current tab has the neutral selected look. The sidebar is
gone, and the page has the full width of the window.

**Phones.** The header bar shows the view's title, and the switcher is a bar
at the bottom, under the player, with the icon above the label. The switch
happens at the 576px breakpoint, in CSS. (The first plan measured when the
tabs fit, as AdwViewSwitcher does; see decision 1.)

**Pages inside a view.** An artist, an album, a letter, a year, a playlist and
search results are pages pushed onto the view, as AdwNavigationView does.
Their header bar has a back button (`go-previous-symbolic`) at the start.
The back button, Alt+← and the browser's Back all go up one page. Unlike
libadwaita, the switcher stays on these pages (see decision 2):

- On wide screens the tabs stay in the header bar, the current view's tab
  marked, and the page shows its title (and subtitle) at its top.
- On phones the header bar shows the page's title, and the bar at the
  bottom stays.

**The views.**

- **Home**: as before.
- **Browse**: on wide screens with the column browser on, the columns, in
  place of Artists and Albums. Links to an artist or an album open in the
  columns. Narrower than 1024px, or with the setting off, `/browse` shows
  the artist list.
- **Artists**: the artist list with its jump list.
- **Albums**: the album list. A secondary menu in its header bar (the HIG's
  `view-more-symbolic`, for this view only) chooses "Group by name" or
  "Group by year". By year, it is the old Years page.
- **Playlists**: as before, with its own split view on wide screens.

**The letter bar.** Kept as a setting, off by default (Preferences ›
Appearance). See decision 3.

**The player.** It floats: a card with rounded corners, inset from the
window's edges, at most 75rem wide. Pages use the full height of the
window and keep room for it at the bottom. The progress bar starts next to
the album art, and grows down into the card on hover.

**The header bar** is solid, also while music plays; it no longer turns
see-through.

**Code.**

- [view-switcher.ts](../src/components/view-switcher/view-switcher.ts) for
  both forms, with the views in one list in
  [views.ts](../src/utils/views.ts): route, title, icon. The tabs are links,
  and are not part of the window's drag area in the installed app.
- [views.ts](../src/utils/views.ts) also knows each route's view, its
  parent page, the Browse links, and the redirects for old routes.
- [header.ts](../src/components/header/header.ts): back button on pushed
  pages, switcher and title in the centre (CSS shows one of them), the
  Albums menu, search and main menu at the end on every page.
- [page-title.ts](../src/styles/page-title.ts): the title in the page, on
  wide screens.
- Removed: `side-nav` and its styles, `--nav-width`, the swipe that opened
  the sidebar, the Letters page and its icons.
  [letter-nav.ts](../src/components/letter-nav/letter-nav.ts) stays, for
  the setting.
- [lit-musicdb.ts](../src/styles/lit-musicdb.ts): no sidebar offset;
  `--app-top` is the header bar, plus the letter bar when it shows;
  `--app-bottom` is the player (`--player-height`, with `--player-gap`)
  plus the switcher bar on phones (`--switcher-height`).

## Testing

- Done: unit tests for the search bar's keys (Ctrl+F, type to search,
  Escape) and closing on blur, the dialogs opening from the menu and from
  the old routes, every old route's redirect, the views and their parents,
  the header bar, and the switcher's current tab on top-level and pushed
  pages.
- Done: browser checks at several widths for the views, the Albums menu,
  back navigation, the Browse tab and its links, the floating player and the
  tabs on pushed pages.
- To do: the screenshots (see [Before going live](#before-going-live)), a
  check in the installed app with music playing, a keyboard-only pass
  through every step, and one with a screen reader.

## Open questions

All answered; see the decisions below.

## Decisions

1. **The switch point:** the 576px breakpoint, in CSS.
2. **The switcher on pushed pages:** phones keep the bottom bar on every
   page. Wide screens keep the tabs in the header bar on every page too:
   a pushed page adds a back button at the start, and shows its title in
   the page itself. (At first, pushed pages showed a back button and their
   title in place of the tabs; with both in the same spot, the tabs went
   missing on those pages, so this was changed.)
3. **The letter bar:** kept as a setting, off by default.
4. **Now playing:** stays a full page, opened from the player bar.
5. **Home:** stays the first tab.

## Before going live

Work to check, and finish where needed, before the new layout ships.

1. **Screenshots.** Update the screenshot script for the new layout and
   take every screenshot again, at both sizes and in both themes. The script
   already opens Preferences, About and Keyboard Shortcuts as dialogs, has
   a search shot and takes Years from `/albums/by-year`. Still to do:
   - Shots of the main menu open, a pushed page (an artist), the Browse tab
     and the Albums menu.
   - Retake every image in `public/assets`, as each one still shows the
     sidebar.
   - Update the README's image tables and the `screenshots` list of the
     manifest in `vite.config.js` to match.
2. **App updates on desktop.** On a phone the update notice is verified.
   On a wide screen, check each place it shows:
   - The mark on the main menu button in the header bar.
   - "Restart to update" as the first menu item, and that it restarts into
     the new version.
   - The banner at the top of Preferences, and its Restart button.
3. **The view switcher bar on Now playing.** On narrow screens the bar at
   the bottom stays visible on the Now playing screen too, as on every other
   page. Its content ends above the bar and is not hidden behind it.
4. **Album art in the player on wide screens.** The floating player feels
   cramped. Make its album art larger on wide screens (it is 75px at every
   size now), with the player's height and `--player-height` following, so
   pages still leave room for it.
5. **Text on narrow screens.** Too few characters fit on a phone. Use a
   smaller text size there, or another way to show more of a long name
   (two lines, or a title that scrolls). Start with the player's track
   title and artist, and the rows of the lists.
6. **Install size claims.** The README and the website say the app needs
   about 57 KB (gzipped) to start, and that every other view loads only when
   it is needed. Build the app and measure the start-up code again: the new
   layout adds the search bar and the view switcher to it and drops the
   sidebar, and the preferences dialog is preloaded once the app is idle.
   Update the number in [README.md](../README.md) and
   [site/index.html](../site/index.html) (twice) if it changed.
7. **The track overlay.** The track details ("Properties",
   [track-info.ts](../src/components/track/track-info.ts)) are still the
   old modal. Check them against the dialog guidelines in the
   [style guide](STYLEGUIDE.md#dialogs) and bring them in line:
   - The shared dialog styles ([dialog.ts](../src/styles/dialog.ts)) in
     place of its own: a header bar with the title in the centre and the
     round close button at the end, closing on Escape, the close button and
     a click outside it (`closedby="any"`), full screen on phones.
   - Sentence case for the close button's label and title ("Close").
   - The details as a boxed list of property rows, as Preferences and
     About show them, instead of a table, with the album art above them.
   - The focus goes back to the track it was opened from once it closes.
8. **The player's progress bar.** It now stops short of the player's end,
   clear of the rounded corner, with a round end of its own
   ([player.ts](../src/styles/player.ts)). Let it run to the very end of
   the player, so the whole width shows the track's progress, with the
   player's corner rounding it off.
9. **The time under the pointer on the progress bar.** In the player it now
   shows below the bar, inside the card, where it covers the track's title
   and is easy to miss. Show it above the bar again, as Now playing and the
   album art overlay do, even though that is outside the card. The bar
   itself keeps growing down into the card on hover
   ([player.ts](../src/styles/player.ts)).
10. **The player's distance from the bottom.** It floats 8px above the
    bottom of the window (or the view switcher bar on phones), which feels
    too close. Raise it a little further; `--player-gap` in
    [lit-musicdb.ts](../src/styles/lit-musicdb.ts) sets that gap, also
    from the window's sides, and `--player-height` follows, so pages keep
    room for it.
11. **The server first for album and artist art.** The server
    (node-mp3stream) is now the last provider for album art, and the second
    for artist art, as [DOMAIN.md](DOMAIN.md#album-art) says. Try it first
    for both, before the online providers: it has the user's own art, and
    asks nothing of an outside service.
    - Move `mp3stream` to the top of the lists in
      [album/config.ts](../src/components/album-art/provider/album/config.ts)
      and
      [artist/config.ts](../src/components/album-art/provider/artist/config.ts).
    - Both lists give it the `mbid` key. Check whether it is then tried for
      albums and artists without a MusicBrainz ID; if not, it should be.
    - Update the order in [DOMAIN.md](DOMAIN.md#album-art), and check the
      tests in
      [populate.test.ts](../src/components/album-art/provider/populate.test.ts)
      and
      [mp3stream.test.ts](../src/components/album-art/provider/mp3stream.test.ts).
