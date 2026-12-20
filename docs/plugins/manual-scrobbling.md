# Manual scrobbling

**Status:** built as a plugin, in the
[jsmusicdb-plugins](https://github.com/lucienimmink/jsmusicdb-plugins)
repository, on the plugin host of 4.7, which added what it needs (see the
end of this page). Removed from the app itself after 4.5.1.

This page describes what the built-in feature did, and what the plugin was
designed to do on the [plugin host](../PLUGINS-PLAN.md). The plugin does more
than the feature did: it can also hold back ListenBrainz listens. The page
ends with what the host API needed for that.

## What it did

Manual scrobbling held Last.fm scrobbles back. With it on, a played track was
saved on the device instead of being sent to Last.fm. It was meant for
listening without a connection, or for checking your history before it went
to Last.fm.

- **The setting.** Preferences › Accounts had a _Scrobbling_ group with a
  _Manual scrobbling_ switch: "Save Last.fm scrobbles to send later instead
  of right away". It was the `manualScrobble` setting, off by default, stored
  with the other settings.
- **When a track counted.** The same rule as every scrobble, decided by the
  player: a track longer than 30 seconds, after half its length or four
  minutes, whichever came first. Nothing about that rule changed with the
  switch on.
- **What was saved.** In `scrobbleTrack()` (`src/utils/lastfm.ts`), when the
  setting was on and a Last.fm account was linked, the track was added to the
  front of a list instead of being sent with `track.scrobble`:

  ```json
  {
    "artist": "Dream Theater",
    "album": "A Dramatic Turn of Events",
    "track": "On the Backs of Angels",
    "timestamp": "1765620000"
  }
  ```

  `artist` is the track artist, not the album artist. `timestamp` is the time
  of the scrobble in seconds since the epoch (UTC), as a string, the form
  `track.scrobble` expects.

- **Where it was saved.** IndexedDB, through `idb-keyval`, under the key
  `scrobble-cache`, newest first. The list had no size limit.
- **What it showed.** When the list was not empty, the _Scrobbling_ group
  showed a _Saved scrobbles_ row: "N tracks waiting to be sent". The old
  address `/scrobble-cache` opened Preferences on Accounts.
- **What it left alone.** ListenBrainz still got every listen at once.
  "Now playing" was still announced to Last.fm. Loving a track still went
  straight to Last.fm.

## What it did not do

The app never sent the saved scrobbles. There was no button to send or clear
them, and turning the switch off did not send them either. The list only
grew. Its count in Preferences was all you could see. A plugin should finish
the job.

Devices that used the feature still have the list under `scrobble-cache` in
IndexedDB. The app no longer reads or removes it, so the plugin can offer to
import it.

## The plugin

A plugin with the id `manual-scrobbling`. It brings the feature back for
Last.fm and adds ListenBrainz: each service has a switch of its own, so a
listener with both accounts linked can hold back Last.fm, ListenBrainz or
both.

```json
{
  "id": "manual-scrobbling",
  "name": "Manual scrobbling",
  "version": "1.0.1",
  "description": "Save Last.fm scrobbles and ListenBrainz listens on this device and send them when you choose.",
  "author": "Lucien Immink",
  "homepage": "https://github.com/lucienimmink/jsmusicdb-plugins/tree/main/plugins/manual-scrobbling",
  "jsmusicdb": "^4.7",
  "entry": "index.js",
  "permissions": ["playback:read", "lastfm:scrobble", "listenbrainz:submit"],
  "contributes": {
    "settings": [
      {
        "key": "lastfm",
        "type": "boolean",
        "title": "Hold back Last.fm scrobbles",
        "subtitle": "Save them on this device to send later",
        "default": true
      },
      {
        "key": "listenbrainz",
        "type": "boolean",
        "title": "Hold back ListenBrainz listens",
        "subtitle": "Save them on this device to send later",
        "default": false
      }
    ],
    "pages": [{ "path": "/saved", "title": "Saved scrobbles" }]
  }
}
```

The defaults keep what the built-in feature did: Last.fm held back,
ListenBrainz sent at once.

### Which switches show

A switch only matters for a service that is linked in Preferences ›
Accounts:

- **Both linked:** both switches show. Either, both or neither can be on.
- **One linked:** only that service's switch shows.
- **Neither linked:** no switches; its page says to link an account first,
  and nothing is held back.

When an account is linked or unlinked (`account-change`), the plugin shows or
hides its switch. Unlinking a service with saved entries keeps them: its
page lists them with "Link Last.fm to send these" (or ListenBrainz)
instead of a _Send_ button.

### What it should do

1. **Hold back** each service whose switch is on and whose account is
   linked. On every `scrobble` event it saves one entry and stops the app
   from sending it to those services. A service whose switch is off still
   gets the scrobble at once, as before. "Now playing" and loving a track are
   never held back.
2. **Save one entry per play**, with the services it still has to go to:

   ```json
   {
     "id": "1765620000-on-the-backs-of-angels-x7k2",
     "artist": "Dream Theater",
     "album": "A Dramatic Turn of Events",
     "track": "On the Backs of Angels",
     "duration": 523,
     "scrobbledAt": 1765620000,
     "pending": ["lastfm", "listenbrainz"]
   }
   ```

   - `artist` is the track artist, as both services expect.
   - `scrobbledAt` is when the track counted as played, in seconds since the
     epoch. Both services get it, as the app sends them today: as
     `timestamp` to Last.fm and as `listened_at` to ListenBrainz.
   - `duration` is in seconds.
   - `pending` lists the services the entry still has to go to. Sending to
     one service removes it from the list; an entry with an empty list is
     gone.

   Entries live in plugin storage, newest first.

3. **Show the saved entries** on its own page, _Saved scrobbles_, at
   `/plugins/manual-scrobbling/saved` in the app's _Plugins_ view: a boxed
   list, newest first, with the track, artist, time and a tag per service
   still pending (_Last.fm_, _ListenBrainz_), and the count per service on
   its _Send_ buttons. The switches stay in Preferences › Plugins.
4. **Send them**, per service, with a _Send to Last.fm_ and a _Send to
   ListenBrainz_ button, and _Send all_ when both have entries:
   - **Last.fm:** batches of at most 50, the most `track.scrobble` takes in
     one call. Last.fm ignores scrobbles older than 14 days: warn before
     sending those, and let the user drop them for Last.fm.
   - **ListenBrainz:** batches of at most 1000 listens, as `listen_type`
     `import`, the type ListenBrainz asks for listens sent later. It has no
     14-day limit, so nothing is dropped.
   - Each batch is removed from that service's pending list once the service
     accepts it. A batch that fails stays, with its error shown, and the
     other service's sending goes on.
5. **Remove them.** Remove one entry (for every service), or clear one
   service's list or the whole list, with a confirmation for clearing.
6. **Import the old list** from the `scrobble-cache` key the first time it
   runs, when that key exists, then remove the key. Those entries only ever
   had Last.fm in mind: they get `pending: ["lastfm"]`.

## What the host API needs

All added to the plugin host of 4.7. Where the first version of this page
listed options, these were chosen:

- **Holding back a scrobble, per service:** a scrobble holder,
  `host.scrobbling.holdBack({ services, hold })`, rather than a cancellable
  event. As the app scrobbles, it asks `services(scrobble)` which of the
  linked services to hold back, sends the rest, and hands the scrobble to
  `hold(scrobble, services)`. When `hold` fails, the app sends it after
  all, so no play is lost. One plugin at a time may hold scrobbles back. It
  stays a message, so it keeps working once plugins run in a sandbox.
- **Knowing which accounts are linked:** `host.accounts.lastfm` and
  `host.accounts.listenbrainz`, never the session key or the token. They
  are up to date before `account-change` reaches the plugin.
- **Hiding a settings row:** `host.settings.setHidden(key, hidden)`.
- **Sending to Last.fm:** `host.lastfm.scrobble(scrobbles)` signs and sends
  up to 50 with the app's secret and the user's session key. The
  `lastfm:scrobble` permission says so.
- **Sending to ListenBrainz:** `host.listenbrainz.submit(listens)` sends up
  to 1000 as `import`, with the user's token and the app as
  `submission_client`. The `listenbrainz:submit` permission says so.
- **A page of its own:** `host.pages.define('/saved', page)`. Once a
  running plugin has a page, the header's view switcher shows a _Plugins_
  view that lists it. (The first version used the `settingsPages` extension
  point, a page inside Preferences › Plugins; that point stays for settings
  that need more than a row.)
- **The old list:** `host.lastfm.takeLegacyScrobbles()` hands the
  `scrobble-cache` list over once and removes it, rather than giving
  plugins the app's own IndexedDB.
