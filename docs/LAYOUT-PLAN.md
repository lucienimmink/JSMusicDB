# Layout Plan: View Switcher, Search Bar and Preferences Dialog

## Goal

Bring the window closer to libadwaita and the
[GNOME HIG](https://developer.gnome.org/hig/), in three moves:

1. **Search moves to the header bar.** A search button opens a search bar
   under the header bar, as AdwSearchBar does. Results show as you type.
2. **The main menu opens every preferences page.** Accounts, Playback,
   Appearance and Library each get an item. They open a preferences dialog
   at that page, as AdwPreferencesDialog does, instead of a page of their
   own. About becomes an about dialog.
3. **A view switcher replaces the sidebar.** The few main views sit as tabs
   in the centre of the header bar on wide screens, and in a bar at the
   bottom on phones, as AdwViewSwitcher and AdwViewSwitcherBar do. Artists,
   albums and search results open as pages with a back button, as
   AdwNavigationView does.

Each step works and ships on its own, in this order.

## Why a view switcher

The HIG offers three ways to move between an app's main views:

- **A sidebar** (AdwNavigationSplitView, AdwOverlaySplitView), for apps with
  many views, such as Settings or Files. That is what the app has now, and
  it takes room from the music on every page.
- **A view switcher**, for "between three and five views". It is what
  GNOME Music, Clocks and Software use. On phones it becomes a bottom bar,
  the layout people know from every music app on their phone.
- **Hierarchical pages only**, with no top-level switching. That is too
  little for a library with several ways in.

The app has nine entries in its sidebar today (Home, Letters, Artists,
Browse, Albums, Years, Playlists, Now playing, Local scrobble cache). Several
are other ways to reach the same music, or not places at all. Folded into
the views they belong to, four are left, which is in the view switcher's
range:

| Today                | After                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------- |
| Home                 | **Home** tab.                                                                                 |
| Artists              | **Artists** tab.                                                                              |
| Letters              | Gone as a view: the jump list on Artists does this. `/letters` goes to `/artists`.            |
| Browse               | On wide screens, with the column browser on, the **Artists** tab shows the columns.           |
| Albums               | **Albums** tab.                                                                               |
| Years                | A choice on **Albums**: group by name or by year, in the view's menu. `/years` keeps working. |
| Playlists            | **Playlists** tab.                                                                            |
| Now playing          | Not a tab: the player bar opens it, as it does now.                                           |
| Local scrobble cache | Preferences › Accounts, under Scrobbling, while it holds tracks.                              |

## The window after all three steps

Wide screens (from 576px; see open questions):

```
┌─────────────────────────────────────────────────────────┐
│        [ Home | Artists | Albums | Playlists ]     🔍 ☰ │  header bar
├─────────────────────────────────────────────────────────┤
│ [ Search the library…                               ] ✕ │  search bar, while open
├─────────────────────────────────────────────────────────┤
│                                                         │
│  Page                                                   │
│                                                         │
├─────────────────────────────────────────────────────────┤
│ Player                                                  │
└─────────────────────────────────────────────────────────┘
```

A page opened from a view, such as an artist:

```
┌─────────────────────────────────────────────────────────┐
│ ‹           Ayreon                                 🔍 ☰ │
│             27 albums                                   │
```

Phones:

```
┌───────────────────────────┐
│          Artists     🔍 ☰ │  header bar: the view's title
├───────────────────────────┤
│  Page                     │
├───────────────────────────┤
│ Player                    │
├───────────────────────────┤
│ Home Artists Albums Lists │  view switcher bar
└───────────────────────────┘
```

## Constraints

- **The web platform first**, as in the [plugin plan](PLUGINS-PLAN.md):
  native `<dialog>`, the popover API, CSS custom properties and container
  queries. No UI framework.
- **Every URL keeps working.** Old routes (`/letters`, `/years`, `/browse`,
  `/settings/:page`, `/scrobble-cache`) send you to where that content went,
  with `replaceState`, so bookmarks and the back button behave.
- **The style guide stays true.** Neutral selection, one accent, the
  surfaces and shades in [STYLEGUIDE.md](STYLEGUIDE.md). Each step updates
  the guide, the screenshots and the changelog with the change.
- **Keyboard first.** Everything here works without a pointer, and keeps
  the focus where people expect it.

## Step 1: Search in the header bar

**What it looks like.** A search button (`system-search-symbolic`) at the
end of the header bar, before the main menu. It is a toggle: pressed while
the search bar is open. The search bar slides down under the header bar,
in the header bar's colour, with a centred entry at most 30rem wide. While
it is open, it is the lowest top bar, so it casts the shade.

**How it works.**

- The button, Ctrl+F, or typing a letter anywhere outside a field opens the
  bar and puts the focus in the entry ("type to search", as AdwSearchBar's
  key capture does).
- Results show as you type, after a short pause (about 250ms). The first
  query pushes `/search/:query`; later ones replace it, so Back leaves the
  search in one step.
- Escape, or the ✕ in the bar, closes it and goes back to where the search
  started. Enter moves the focus to the first result.
- The search field leaves the sidebar.

**Code.**

- A new `search-bar` component, placed under `main-header` in
  [LitMusicdb.ts](../src/LitMusicdb.ts). `--app-top` grows by its height
  while it is open, as it does for the letter bar.
- [header.ts](../src/components/header/header.ts) gets the toggle;
  [navigation-service.ts](../src/services/navigation-service.ts) gets a
  `search-request` event, like `menu-request`.
- [search.ts](../src/components/search/search.ts) only shows results. The
  form in [side-nav.ts](../src/components/side-nav/side-nav.ts) goes.

## Step 2: Preferences and About in the main menu

**The menu.** Two sections, the HIG's way of grouping items in a menu:

```
┌──────────────────────┐
│ Preferences          │  section label
│   Accounts           │
│   Playback           │
│   Appearance         │
│   Library            │
├──────────────────────┤
│ Keyboard Shortcuts   │
│ About JSMusicDB      │
└──────────────────────┘
```

The HIG asks for a single "Preferences" item. Listing the pages goes
against that, on purpose: there are only four, and each is one click
closer. The section label keeps the menu readable. Keyboard Shortcuts comes
with step 1, as the app then has shortcuts worth listing (Ctrl+F, Escape,
the player keys).

**The preferences dialog.** Preferences become a dialog over the current
view instead of a page, as AdwPreferencesDialog is:

- A modal `<dialog>`, about 40rem wide and at most 90% of the window high,
  with a view switcher at the top for its four pages. On phones it fills
  the screen, with a close button in its header bar.
- Each menu item opens the dialog at its page. `/settings/:page` still
  works: it opens the dialog at that page over Home.
- The rows stay as they are: [settings.ts](../src/components/settings/settings.ts)
  already builds boxed lists. The dialog replaces its split-view sidebar.
- The update notice ([update-alert.ts](../src/components/alerts/update-alert.ts))
  becomes a banner at the top of the dialog, as AdwBanner is.

**The about dialog.** As AdwAboutDialog: the app icon, name, version and
links to the website, the source and the issue tracker, with Credits and
Legal as pages inside it. The library statistics move from About to
Preferences › Library.

**The update mark.** Stays on the menu button. In the menu it moves to a new
first item, "Restart to update", shown only while an update waits. That
item does what it says, instead of pointing to a page that does.

## Step 3: The view switcher

**Wide screens.** The view switcher sits in the centre of the header bar, in
place of the title. Each tab has an icon and a label, side by side. The
current tab has the neutral selected look. The sidebar goes, and the page
has the full width of the window.

**Phones.** The header bar shows the view's title, and the switcher moves to
a bar at the bottom, under the player, with the icon above the label. The
switch happens when the tabs no longer fit, as AdwViewSwitcher's policy
does. That is measured, not a fixed breakpoint.

**Pages inside a view.** An artist, an album, a letter, a year, a playlist and
search results are pages pushed onto the view, as AdwNavigationView does.
Their header bar has a back button (`go-previous-symbolic`) at the start and
their title and subtitle in the centre. The switcher does not show on these
pages: in the header bar on wide screens, and at the bottom on phones. The
back button, Alt+Left and the browser's Back all go up one page.

**The views.**

- **Home**: as now.
- **Artists**: the artist list with its jump list. With the column browser
  on, on wide screens, it shows the columns instead.
- **Albums**: the album list. A secondary menu in its header bar (the HIG's
  `view-more-symbolic`, for this view only) chooses "Group by name" or
  "Group by year". By year, it is today's Years page.
- **Playlists**: as now, with its own split view on wide screens.

**The letter bar.** It goes. The jump list on Artists and Albums does the
same job, without a bar on every page. See the open questions.

**Code.**

- A new `view-switcher` component for both forms, with the views in one
  list: route, title, icon.
- [header.ts](../src/components/header/header.ts): back button on pushed
  pages, switcher or title in the centre, search and main menu at the end
  on every page.
- [routes.ts](../src/routes.ts): each route knows its view and whether it is
  a top-level page or a pushed one; redirects for the old routes.
- Removed: [side-nav.ts](../src/components/side-nav/side-nav.ts) and its
  styles, [letter-nav.ts](../src/components/letter-nav/letter-nav.ts),
  `--nav-width`, and the swipe that opens the sidebar.
- [lit-musicdb.ts](../src/styles/lit-musicdb.ts): no sidebar offset;
  `--app-top` is the header bar, plus the search bar while it is open;
  a `--app-bottom` for the player and the switcher bar on phones.

## Testing

- Unit tests for the search bar's keys (Ctrl+F, type to search, Escape),
  the dialog opening at each page from the menu and from `/settings/:page`,
  every old route's redirect, and the switcher's current tab on top-level
  and pushed pages.
- The screenshot script, at both sizes and in both themes, for: each view,
  a pushed page, the search bar open with results, the main menu open, the
  preferences dialog on each page, and the about dialog.
- A keyboard-only pass through every step, and one with a screen reader.

## Open questions

1. **The switch point.** Measure when the tabs fit (as libadwaita does), or
   keep it simple with the 576px breakpoint?
2. **The switcher on pushed pages.** libadwaita hides it, as above. Phone
   music apps usually keep the bottom bar on every page. Follow libadwaita,
   or keep the bar on phones?
3. **The letter bar.** Drop it for the jump list, as planned, or keep it as a
   setting for people who use it all the time?
4. **Now playing.** Keep it as a full page opened from the player bar, or
   make it a sheet that slides up over the view (AdwBottomSheet)? The sheet
   keeps the view under it, so closing it lands exactly where you were.
5. **Home.** Keep it as the first tab, or fold its parts (recently listened,
   recently added) into the other views and have four tabs without it?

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
