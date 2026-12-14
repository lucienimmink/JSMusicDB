# Manual scrobbling

**Status:** removed from the app after 4.5.1, waiting to come back as a
plugin.

This page describes what the built-in feature did, so it can be rebuilt as a
plugin once the [plugin host](../PLUGINS-PLAN.md) exists. The plugin does
more than the feature did: it can also hold back ListenBrainz listens. The
page ends with what the host API needs before that can happen.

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
  "version": "1.0.0",
  "description": "Save Last.fm scrobbles and ListenBrainz listens on this device and send them when you choose.",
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
    "settingsPages": [{ "id": "saved", "title": "Saved scrobbles" }]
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
- **Neither linked:** no switches; the plugin's row says to link an account
  first, and nothing is held back.

When an account is linked or unlinked (`account-change`), the plugin shows or
hides its switch. Unlinking a service with saved entries keeps them: the
settings page lists them with "Link Last.fm to send these" (or ListenBrainz)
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
     "id": "1765620000-on-the-backs-of-angels",
     "artist": "Dream Theater",
     "album": "A Dramatic Turn of Events",
     "track": "On the Backs of Angels",
     "duration": 523,
     "mbid": "release-mbid-when-known",
     "scrobbledAt": 1765620000,
     "startedAt": 1765619740,
     "pending": ["lastfm", "listenbrainz"]
   }
   ```

   - `artist` is the track artist, as both services expect.
   - `scrobbledAt` is when the track counted as played, in seconds since the
     epoch: the `timestamp` Last.fm gets, as the app sends it today.
   - `startedAt` is when the track started: the `listened_at` ListenBrainz
     gets, as the app sends it today.
   - `pending` lists the services the entry still has to go to. Sending to
     one service removes it from the list; an entry with an empty list is
     gone.

   Entries live in plugin storage, newest first.

3. **Show the saved entries** on its settings page: a boxed list, newest
   first, with the track, artist, time and a tag per service still pending
   (_Last.fm_, _ListenBrainz_). Its row in Preferences › Plugins gives the
   count per service: "12 for Last.fm, 3 for ListenBrainz".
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
   had Last.fm in mind: they get `pending: ["lastfm"]`, and as they have no
   start time, `startedAt` is left out.

## What the host API needs

The [plugin plan](../PLUGINS-PLAN.md) does not cover this plugin yet:

- **Holding back a scrobble, per service.** The plan says plugins add to the
  app and do not change it. But this plugin has to stop the app's own
  scrobble to Last.fm, to ListenBrainz, or to both. Options: a `scrobble`
  event that can be cancelled per service (`event.preventDefault('lastfm')`),
  or a "scrobble handler" contribution that the app hands each scrobble to,
  with the services to hold back, instead of sending it there.
- **Knowing which accounts are linked**: `host.accounts` with `lastfm` and
  `listenbrainz` as booleans, next to the `account-change` event the host
  already has. Never the session key or the token.
- **Hiding a settings row**, such as `host.settings.setHidden(key, hidden)`,
  so the switch of an unlinked service does not show. Until then, both rows
  show, and the plugin ignores the switch of a service that is not linked.
- **Sending to Last.fm.** Scrobbles are signed with the app's API secret and
  the user's session key. Neither should reach a plugin. The host needs a
  command such as `host.lastfm.scrobble(entries)` that signs and sends a
  batch of up to 50, behind a `lastfm:scrobble` permission.
- **Sending to ListenBrainz.** Listens are sent with the user's token, which
  should not reach a plugin either. The host needs
  `host.listenbrainz.submit(listens)` that sends a batch of up to 1000 as
  `import`, adds the token and the app's `submission_client`, and lives
  behind a `listenbrainz:submit` permission.
- **The `settingsPages` extension point**, for the list of saved entries.
  The plan lists it but does not build it first.
- **Reading an old IndexedDB key**, for the import. Plugin storage is
  namespaced, so the host either migrates `scrobble-cache` into the plugin's
  storage when the plugin is installed, or the plugin reads it once by its
  own means.
