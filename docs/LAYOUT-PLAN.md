# Layout Plan: View Switcher, Search Bar and Preferences Dialog

**Status:** steps 1 to 3 are done, on the `feature/new-layout` branch and
under Unreleased in the [changelog](CHANGELOG.md). Some parts ended up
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
- Done: browser checks for the items under
  [Before going live](#before-going-live), with music playing (a silent
  track from a stand-in server).
- To do: the screenshots (see [Before going live](#before-going-live)), a
  check in the installed app, a keyboard-only pass through every step, and
  one with a screen reader.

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
Items 2 to 11 are done; item 1 needs a run of the screenshot script on
your own library.

1. **Screenshots.** The script is ready for the new layout; the
   screenshots themselves are still to take.
   - Done: [screenshots.mjs](../scripts/screenshots.mjs) opens Preferences,
     About and Keyboard Shortcuts as dialogs, has a search shot, takes
     Years from `/albums/by-year`, and has new shots of the main menu open
     (`menu`), the Albums menu open (`albums-menu`) and a track's
     Properties (`properties`). The artist page is the pushed page and
     `browse` the Browse tab. Between shots it closes dialogs, menus and
     the search bar.
   - Done: the README has sections for the new shots, and its headings and
     image descriptions use the new layout's words (Preferences, the main
     menu, the floating player, Restart). The manifest's update screenshot
     says "Preferences … ready to restart". The website's text
     ([site-src/index.html](../site-src/index.html)) says Preferences,
     the Browse tab and Restart to update.
   - To do: run `pnpm screenshots` (it replaces every image in
     `public/assets`), then `pnpm site:images` for the website's resized
     copies. Until then the README's new sections show no image.
2. **App updates on desktop.** Done, checked at 1600px with an update
   announced through `updateService`: the dot and "(update available)"
   label on the main menu button, "Restart to update" as the first menu
   item, and the banner with its Restart button at the top of Preferences.
   Both Restart buttons start the update. Not checked: the restart into a
   really new version, which needs a new build behind the service worker.
3. **The view switcher bar on Now playing.** Done. On phones Now playing
   ends above the bar (`--np-height` in
   [now-playing.ts](../src/styles/now-playing.ts)), so its controls and
   the playlist it slides up are no longer hidden behind it; the playlist's
   drag distance follows.
4. **Album art in the player on wide screens.** Done: 96px from 768px,
   75px below (`--player-art` in
   [lit-musicdb.ts](../src/styles/lit-musicdb.ts)); the card's height and
   `--player-height` follow.
5. **Text on narrow screens.** Done: below 576px the player's title and
   artist are 1.0625rem and 0.9375rem (were 1.25rem and 1.0625rem), and
   the rows of the artist, album and track lists 0.9375rem, with 0.75rem
   at their sides instead of 1rem.
6. **Install size claims.** Done. Measured the same way on both (the entry
   module and its static imports, gzipped): 56.8 KB on `main`, 59.9 KB
   with the new layout, plus 1.6 KB of CSS. The README and the website
   ([site-src/index.html](../site-src/index.html), twice) now say about
   60 KB. (`site/` is the website's build output; `pnpm site:build`
   updates it.)
7. **The track overlay.** Done:
   [track-info.ts](../src/components/track/track-info.ts) uses the shared
   dialog styles, with "Properties" in the centre of its header bar and
   the round "Close" button at the end. It closes on Escape, the close
   button or a click outside it, fills the screen on phones, and shows the
   album art above groups of property rows (Track, Audio, File). The
   native dialog gives the focus back to the track's info button. It is
   up to 56rem wide: with room, the art sits beside the groups, and on
   wide windows Track and Audio sit side by side, by a container query on
   the dialog's width. Its old
   styles (`track-modal.ts`) are gone.
8. **The player's progress bar.** Done: it runs to the card's end, cut
   along the card's rounded corner by a mask, also while it grows on hover.
9. **The time under the pointer on the progress bar.** Done: it shows
   above the bar again, outside the card, as on Now playing; the bar still
   grows down into the card.
10. **The player's distance from the bottom.** Done: `--player-gap` is
    16px (was 8px), from the bottom and the sides of the window. On phones
    it stays 8px, above the view switcher bar.

Found while checking: after a reload, a resumed track did not show in the
player until the first click, as the player's `track` was not reactive
(older than this layout, but the floating card made the empty player
stand out). Fixed in [player.ts](../src/components/player/player.ts).

11. **The server first for album and artist art.** Done. The server
    (node-mp3stream) was the last provider for album art and the second for
    artist art. It is now asked first, on its own; only when it has no art
    are the online providers asked, all at once, taking the first image
    ([populate.ts](../src/components/album-art/provider/populate.ts),
    `findArt`). The order in the configs
    ([album](../src/components/album-art/provider/album/config.ts),
    [artist](../src/components/album-art/provider/artist/config.ts)) had no
    effect before: every provider was asked at once.
    - The server looks art up by MusicBrainz ID only. Without one in the
      tags, the ID still comes from Last.fm first, and without that, the
      server is not asked.
