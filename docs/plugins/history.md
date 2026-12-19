# Listening history

**Status:** built, as the [history
plugin](https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/history)
for JSMusicDB 4.11 and newer. It is still in the app as well, at `/history`:
see `src/components/history/` and `src/utils/history/`. The [listening history
plugin plan](../HISTORY-PLUGIN-PLAN.md) says how it leaves the app. Both look
the same, and differ from this design in a few places. The page opens from a
link on the home page, as the main menu only opens dialogs. The views are
sections of one page, with the timeline and the clock side by side on wide
screens. The source switch is a toggle group on the page. The plugin's
settings are in Preferences › Plugins, the app's in Preferences › Accounts.
The timeline and the clock show their numbers on hover; choosing a bar does
not open its scrobbles. The home panel shows the top album too. Not built: the
menu for exact ranges such as a calendar month, and a play button. The rest of
this page is the design it started from.

A page that shows what you listened to over a period: last week, last month,
last year and so on. It uses the scrobbles that Last.fm or ListenBrainz
already keep. The home page only shows the last few tracks under _Recently
listened_; this plugin is for looking back further.

It is the _Listening stats_ example in the [plugin plan](../PLUGINS-PLAN.md),
worked out in more detail.

## Where the data comes from

The plugin keeps no scrobbles of its own. It reads them from the account the
user linked, so the history also has what was played on other devices and in
other players.

- **Last.fm.** `user.gettopartists`, `user.gettopalbums` and
  `user.gettoptracks` take a `period` of `7day`, `1month`, `3month`, `6month`,
  `12month` or `overall`. `user.getrecenttracks` takes `from` and `to`, for
  the timeline and for ranges Last.fm has no period for. Reading needs the
  API key, not the session key.
- **ListenBrainz.** The statistics API (`/1/stats/user/{user}/artists`,
  `…/releases`, `…/recordings`, `…/listening-activity`, `…/daily-activity`)
  takes a `range` of `this_week`, `week`, `this_month`, `month`, `quarter`,
  `half_yearly`, `this_year`, `year` or `all_time`. Statistics are public and
  need no token. ListenBrainz works them out once a day, so today's listens
  show up tomorrow.

When both accounts are linked, a switch in the header bar picks the source.
The plugin does not merge them: both usually hold the same scrobbles, so
adding them up would count every play twice.

## The page

A page at `/plugins/history`, in the main menu as _Listening history_.

**The period.** A toggle group under the header bar: _Week_, _Month_,
_Year_, _All time_. A menu next to it picks the exact range, such as "Last 7
days" or "This week", or a calendar month or year from the past, as far back
as the account goes. The period is part of the address
(`/plugins/history/month`), so the back button and a bookmark keep it.

**The views.** Tabs, or a column on wide screens:

- **Overview.** The number of scrobbles, different artists and different
  tracks, and the change from the period before ("+12% on last month"). Below
  it the top artist, album and track, with their art.
- **Top artists, albums and tracks.** Ranked lists with the play count as a
  bar behind each row. Each list shows 10 rows and a _Show more_ button.
- **Timeline.** Plays per day for a week or month, per week for a year, per
  month for all time, as a bar chart. Choosing a bar opens the scrobbles of
  that day, week or month, newest first.
- **Listening clock.** For ListenBrainz: a grid of weekdays against hours,
  darker where you listened more. Last.fm has no endpoint for it, so for
  Last.fm the plugin works it out from `user.getrecenttracks`, only for a week
  or a month, to keep the number of calls small.

**Your collection.** Artists, albums and tracks that are in the collection
link to their page in the app, and a play button plays them. Those that are
not are shown in a lighter colour, with a link to Last.fm or ListenBrainz.
Matching compares names without case and surrounding spaces, as the home
page does.

**Home panel.** Optional, from a setting: a small panel on the home page with
this week's top artist and number of scrobbles. It opens the page.

## How it should look and behave

- Built from the app's shared stylesheets: boxed lists for the rankings, the
  toggle group and panels from the [style guide](../STYLEGUIDE.md).
- **CSS over JS.** Bars, the timeline and the clock are plain elements sized
  with a custom property (`style="--share: 0.42"`) and drawn with CSS: no
  chart library and no canvas. Colours come from `--primary` and the other app
  properties, so the charts follow the accent colour and dark mode.
- The timeline and the clock have a table alternative for screen readers,
  with the same numbers.
- Answers are cached in plugin storage: for an hour for periods that include
  today, and for good for periods in the past. The page shows the cached data
  at once, and a spinner while it fetches newer data. Offline it shows the
  cache with a note that it may be out of date.
- Calls are spread out and limited to a few at a time, as both services ask.
  A failed call shows a message with _Try again_ in the view it belongs to,
  not over the whole page.

## Settings

| Key         | Type    | Title                              | Default |
| ----------- | ------- | ---------------------------------- | ------- |
| `source`    | choice  | Source: Last.fm or ListenBrainz    | Last.fm |
| `period`    | choice  | Period to open with                | Week    |
| `homePanel` | boolean | Show this week on the home page    | Off     |
| `onlyOwned` | boolean | Only show music in your collection | Off     |

## The manifest

```json
{
  "id": "history",
  "name": "Listening history",
  "version": "1.0.0",
  "description": "What you listened to last week, last month or last year.",
  "jsmusicdb": "^4.6",
  "entry": "index.js",
  "permissions": [
    "accounts:read",
    "library:read",
    "playback:control",
    "network:ws.audioscrobbler.com",
    "network:api.listenbrainz.org"
  ],
  "contributes": {
    "pages": [{ "path": "/history", "title": "Listening history" }],
    "homePanels": [{ "id": "this-week", "title": "This week" }],
    "settings": [
      {
        "key": "source",
        "type": "choice",
        "title": "Source",
        "options": ["lastfm", "listenbrainz"],
        "default": "lastfm"
      },
      {
        "key": "period",
        "type": "choice",
        "title": "Period to open with",
        "options": ["week", "month", "year", "all"],
        "default": "week"
      },
      {
        "key": "homePanel",
        "type": "boolean",
        "title": "Show this week on the home page",
        "default": false
      },
      {
        "key": "onlyOwned",
        "type": "boolean",
        "title": "Only show music in your collection",
        "default": false
      }
    ]
  }
}
```

## What the host API needs

- **The linked accounts.** The Last.fm user name and the ListenBrainz user
  name, read-only, and the `account-change` event. Never the session key or
  the token: reading history does not need them. An `accounts:read`
  permission covers this.
- **The Last.fm API key.** Every Last.fm call needs it. Either the host gives
  it to plugins with this permission (it is not secret, it ships in the app),
  or the host offers `host.lastfm.get(method, params)`, which adds the key
  and the app's timeout. The second keeps the key in one place and lets the
  host share the app's cache.
- **Library lookups by name**: find an artist, album or track in the
  collection from the names a service returns. The plan's read-only library
  search covers this if it matches names the way _Recently listened_ does.
- **A `choice` settings row**, next to `boolean` and `number`.
- **The `homePanels` extension point**, already the first one the plan builds.
